package com.family.portfolio.account;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.nio.file.attribute.PosixFilePermissions;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Single-writer, append-only journal on an operator-provided remote filesystem.
 * Never auto-create/recreate the journal during deletion or restore.
 * The checkpoint detects torn or independently truncated writes. A coordinated
 * rollback of both files requires independent operator evidence (disaster mode).
 */
final class DeletionJournal implements AutoCloseable {
    static final String HEADER="PORTFOLIO-DELETIONS-V1 ";
    static final long MAX_BYTES=16L*1024*1024;
    static final Set<String> REMOTE_TYPES=Set.of("nfs","nfs4");
    private static final Set<String> MODES=Set.of("P","C","A");
    record Entry(UUID id, Instant time) {}
    record State(String mode, Entry entry) {}
    private final Path dir,log,head;
    private final FileChannel lockChannel;
    private final FileLock lock;
    private final Map<UUID,State> states=new LinkedHashMap<>();
    private UUID identity;
    private String digest;

    static Path configuredDirectory() throws IOException {
        String configured=System.getenv("PORTFOLIO_DELETION_JOURNAL_PATH");
        if(configured==null||configured.isBlank())throw new IOException("Deletion journal is not configured");
        Path path=Path.of(configured);
        if(!Files.isDirectory(path,LinkOption.NOFOLLOW_LINKS)||Files.isSymbolicLink(path))
            throw new IOException("Deletion journal directory unavailable");
        // Explicit test flag is set only in the isolated QA Compose file.
        if(!"true".equals(System.getenv("PORTFOLIO_DELETION_JOURNAL_TEST_LOCAL")) &&
            !REMOTE_TYPES.contains(Files.getFileStore(path).type().toLowerCase(Locale.ROOT)))
            throw new IOException("Deletion journal must be on approved remote storage");
        if(!"true".equals(System.getenv("PORTFOLIO_DELETION_JOURNAL_TEST_LOCAL")) &&
            !Files.getPosixFilePermissions(path,LinkOption.NOFOLLOW_LINKS).equals(PosixFilePermissions.fromString("rwx------")))
            throw new IOException("Deletion journal directory must be private");
        return path;
    }
    static DeletionJournal open(boolean initialize) throws IOException {return new DeletionJournal(configuredDirectory(),initialize);}
    static DeletionJournal openRepair(String oldHead,String candidate) throws IOException {
        return new DeletionJournal(configuredDirectory(),false,oldHead,candidate);
    }
    DeletionJournal(Path dir,boolean initialize) throws IOException {this(dir,initialize,null,null);}
    private DeletionJournal(Path dir,boolean initialize,String oldHead,String candidate) throws IOException {
        this.dir=dir; log=dir.resolve("journal.log");head=dir.resolve("journal.head");
        Path lockPath=dir.resolve("journal.lock");
        if(initialize&&!Files.exists(lockPath,LinkOption.NOFOLLOW_LINKS)){
            try{Files.createFile(lockPath,PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));}
            catch(FileAlreadyExistsException ignored){}
        }
        regular(lockPath);
        lockChannel=FileChannel.open(lockPath,StandardOpenOption.WRITE,LinkOption.NOFOLLOW_LINKS);
        FileLock acquired=null;
        try{
            acquired=lockChannel.tryLock();
            if(acquired==null)throw new IOException("Deletion journal is busy");
            boolean existing=Files.exists(log,LinkOption.NOFOLLOW_LINKS)||Files.exists(head,LinkOption.NOFOLLOW_LINKS);
            if(oldHead!=null)readRepair(oldHead,candidate);
            else if(existing||!initialize)read();
        }catch(Exception e){
            if(acquired!=null)acquired.release();
            lockChannel.close();
            throw new IOException("Deletion journal unavailable or invalid",e);
        }
        lock=acquired;
    }
    private static void regular(Path path) throws IOException {
        if(!Files.isRegularFile(path,LinkOption.NOFOLLOW_LINKS))throw new IOException("Missing or invalid journal file");
        if(!Files.getPosixFilePermissions(path,LinkOption.NOFOLLOW_LINKS).equals(PosixFilePermissions.fromString("rw-------")))
            throw new IOException("Journal file permissions are not private");
    }
    private static String sha(byte[] data){
        try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data));}
        catch(java.security.NoSuchAlgorithmException e){throw new IllegalStateException(e);}
    }
    private static UUID uuid(String s) throws IOException {
        try{UUID id=UUID.fromString(s);if(!id.toString().equals(s))throw new IllegalArgumentException();return id;}
        catch(IllegalArgumentException e){throw new IOException("Invalid journal UUID",e);}
    }
    private void read() throws IOException {
        regular(log);regular(head);
        if(Files.size(log)>MAX_BYTES||Files.size(head)!=65)throw new IOException("Invalid journal size");
        byte[] bytes=Files.readAllBytes(log);
        digest=sha(bytes);
        if(!Files.readString(head,StandardCharsets.US_ASCII).equals(digest+"\n"))
            throw new IOException("Journal checkpoint mismatch");
        parse(bytes);
    }
    // Only a single, complete, appended record can be repaired. Never rebuild
    // a missing head, accept truncation, or overwrite arbitrary corrupt history.
    private void readRepair(String oldHead,String candidate) throws IOException {
        regular(log);regular(head);
        if(!oldHead.matches("[0-9a-f]{64}")||candidate==null||!candidate.matches("[0-9a-f]{64}")||
            oldHead.equals(candidate)||Files.size(log)>MAX_BYTES||Files.size(head)!=65)
            throw new IOException("Invalid repair evidence");
        byte[] bytes=Files.readAllBytes(log);
        if(!Files.readString(head,StandardCharsets.US_ASCII).equals(oldHead+"\n")||
            !sha(bytes).equals(candidate)||bytes.length<2||bytes[bytes.length-1]!='\n')
            throw new IOException("Repair evidence differs");
        int previous=bytes.length-2;
        while(previous>=0&&bytes[previous]!='\n')previous--;
        if(previous<0||!sha(Arrays.copyOf(bytes,previous+1)).equals(oldHead))
            throw new IOException("Not a single complete appended journal record");
        parse(bytes);
        digest=candidate;
    }
    private void parse(byte[] bytes) throws IOException {
        String raw=new String(bytes,StandardCharsets.US_ASCII);
        if(!raw.endsWith("\n")||!raw.startsWith(HEADER))throw new IOException("Incomplete journal");
        String[] lines=raw.substring(0,raw.length()-1).split("\n",-1);
        identity=uuid(lines[0].substring(HEADER.length()));
        for(int i=1;i<lines.length;i++){
            String[] fields=lines[i].split(" ",-1);
            if(fields.length!=3||!MODES.contains(fields[0]))throw new IOException("Invalid journal record");
            Instant instant;
            try{instant=Instant.parse(fields[2]);}
            catch(Exception e){throw new IOException("Invalid deletion time",e);}
            if(!instant.toString().equals(fields[2])||instant.getNano()%1000!=0)throw new IOException("Invalid deletion timestamp");
            apply(fields[0],new Entry(uuid(fields[1]),instant));
        }
    }
    private void apply(String mode,Entry entry) throws IOException {
        State old=states.get(entry.id());
        if(mode.equals("P")){
            if(old!=null&&!old.mode().equals("A"))throw new IOException("Unexpected deletion intent");
        }else if(old==null||!old.mode().equals("P")||!old.entry().equals(entry)){
            throw new IOException("Unexpected deletion outcome");
        }
        states.put(entry.id(),new State(mode,entry));
    }
    private void writeNew(Path target,byte[] data) throws IOException {
        try(var f=FileChannel.open(target,Set.of(StandardOpenOption.CREATE_NEW,StandardOpenOption.WRITE,LinkOption.NOFOLLOW_LINKS),
                PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")))){
            ByteBuffer b=ByteBuffer.wrap(data);while(b.hasRemaining())f.write(b);f.force(true);
        }
    }
    private void syncDirectory() throws IOException {try(var f=FileChannel.open(dir,StandardOpenOption.READ)){f.force(true);}}
    private void checkpoint() throws IOException {
        digest=sha(Files.readAllBytes(log));
        Path temp=dir.resolve("journal.head."+UUID.randomUUID()+".tmp");
        try{
            writeNew(temp,(digest+"\n").getBytes(StandardCharsets.US_ASCII));
            Files.move(temp,head,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
            syncDirectory();
        }finally{Files.deleteIfExists(temp);}
    }
    UUID identity(){return identity;}
    String digest(){return digest;}
    void initialize(UUID id) throws IOException {
        if(identity!=null)throw new IOException("Journal already exists");
        writeNew(log,(HEADER+id+"\n").getBytes(StandardCharsets.US_ASCII));
        checkpoint();identity=id;
    }
    void append(String mode,Entry entry) throws IOException {
        regular(log);regular(head);
        if(!sha(Files.readAllBytes(log)).equals(digest)||!Files.readString(head).equals(digest+"\n"))
            throw new IOException("Journal changed since verification");
        byte[] line=(mode+" "+entry.id()+" "+entry.time()+"\n").getBytes(StandardCharsets.US_ASCII);
        if(Files.size(log)+line.length>MAX_BYTES)throw new IOException("Journal capacity reached");
        apply(mode,entry);
        try(var f=FileChannel.open(log,StandardOpenOption.WRITE,StandardOpenOption.APPEND,LinkOption.NOFOLLOW_LINKS)){
            ByteBuffer b=ByteBuffer.wrap(line);while(b.hasRemaining())f.write(b);f.force(true);
        }
        checkpoint();
    }
    static Map<UUID,Entry> tombstones(JdbcTemplate db){
        Map<UUID,Entry> result=new HashMap<>();
        for(Entry e:db.query("SELECT account_uuid,deleted_at FROM deleted_accounts",
            (rs,n)->new Entry(rs.getObject(1,UUID.class),rs.getTimestamp(2).toInstant())))result.put(e.id(),e);
        return result;
    }
    void checkIdentity(JdbcTemplate db) throws IOException {
        UUID dbId=db.queryForObject("SELECT journal_id FROM backup_safety WHERE singleton AND initialized",UUID.class);
        if(identity==null||!identity.equals(dbId))throw new IOException("Journal identity differs from database");
    }
    Map<UUID,Entry> committed() throws IOException {
        Map<UUID,Entry> out=new HashMap<>();
        for(State s:states.values()){
            if(s.mode().equals("P"))throw new IOException("Unresolved deletion intent");
            if(s.mode().equals("C"))out.put(s.entry().id(),s.entry());
        }
        return out;
    }
    // Validate every terminal record, pending outcome and live identity
    // before touching either journal file. The caller holds the ownership graph
    // locks as well as this journal's exclusive lock.
    private List<State> liveOutcomes(JdbcTemplate db) throws IOException {
        checkIdentity(db);
        Map<UUID,Entry> actual=tombstones(db);
        for(State s:states.values()){
            Entry e=s.entry();
            if(s.mode().equals("C")&&!e.equals(actual.get(e.id())))throw new IOException("Live deletion history differs");
            if(s.mode().equals("A")&&actual.containsKey(e.id()))throw new IOException("Live deletion history differs");
        }
        for(Entry e:actual.values()){
            State s=states.get(e.id());
            if(s==null||s.mode().equals("A")||!s.entry().equals(e))throw new IOException("Journal is incomplete");
        }
        if(Boolean.TRUE.equals(db.queryForObject("SELECT EXISTS (SELECT 1 FROM members m JOIN deleted_accounts d USING(account_uuid))",Boolean.class)))
            throw new IOException("Live deletion history differs");
        List<State> outcomes=new ArrayList<>();
        for(State s:states.values()){
            if(!s.mode().equals("P"))continue;
            Entry e=s.entry();
            if(e.equals(actual.get(e.id())))outcomes.add(new State("C",e));
            else if(Boolean.TRUE.equals(db.queryForObject("SELECT EXISTS (SELECT 1 FROM members WHERE account_uuid=?)",Boolean.class,e.id())))
                outcomes.add(new State("A",e));
            else throw new IOException("Cannot reconcile deletion intent");
        }
        return outcomes;
    }
    private void finishLive(JdbcTemplate db,List<State> outcomes) throws IOException {
        for(State s:outcomes)append(s.mode(),s.entry());
        if(!tombstones(db).equals(committed()))throw new IOException("Live deletion history differs");
    }
    void verifyLive(JdbcTemplate db) throws IOException {
        finishLive(db,liveOutcomes(db));
    }
    void repairLive(JdbcTemplate db,String oldHead,String candidate) throws IOException {
        List<State> outcomes=liveOutcomes(db);
        // Recheck the two approved hashes under the same exclusive lock.
        regular(log);regular(head);
        if(!digest.equals(candidate)||!sha(Files.readAllBytes(log)).equals(candidate)||
            !Files.readString(head,StandardCharsets.US_ASCII).equals(oldHead+"\n"))
            throw new IOException("Repair evidence changed");
        checkpoint();
        finishLive(db,outcomes);
    }
    @Override public void close() throws IOException {try{lock.release();}finally{lockChannel.close();}}
}

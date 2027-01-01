package com.family.portfolio.account;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.io.IOException;
import java.nio.file.*;
import java.time.Instant;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

class DeletionJournalTest {
    @TempDir Path dir;
    private final UUID id=UUID.randomUUID(),account=UUID.randomUUID();
    private final DeletionJournal.Entry entry=new DeletionJournal.Entry(account,Instant.parse("2027-01-01T00:00:00Z"));
    @Test void missingJournalNeverAutomaticallyCreated() {
        assertThrows(IOException.class,()->new DeletionJournal(dir,false));
        assertFalse(Files.exists(dir.resolve("journal.log")));
    }
    @Test void durableIntentRequiresOutcomeAndCommittedSurvivesReopen() throws Exception {
        try(var j=new DeletionJournal(dir,true)){j.initialize(id);j.append("P",entry);assertThrows(IOException.class,j::committed);}
        try(var j=new DeletionJournal(dir,false)){
            assertThrows(IOException.class,j::committed);
            j.append("C",entry);
        }
        try(var j=new DeletionJournal(dir,false)){
            assertEquals(id,j.identity());assertEquals(entry,j.committed().get(account));
            assertThrows(IOException.class,()->j.append("P",entry));
        }
    }
    @Test void abortedIntentDoesNotBecomeTombstoneAndCanBeRetried() throws Exception {
        try(var j=new DeletionJournal(dir,true)){
            j.initialize(id);j.append("P",entry);j.append("A",entry);
            assertTrue(j.committed().isEmpty());
            var retry=new DeletionJournal.Entry(account,entry.time().plusSeconds(1));
            j.append("P",retry);j.append("C",retry);assertEquals(retry,j.committed().get(account));
        }
    }
    @Test void mismatchingCheckpointFailsClosed() throws Exception {
        try(var j=new DeletionJournal(dir,true)){j.initialize(id);j.append("P",entry);j.append("C",entry);}
        Files.writeString(dir.resolve("journal.log"),"garbage",StandardOpenOption.APPEND);
        assertThrows(IOException.class,()->new DeletionJournal(dir,false));
    }
}

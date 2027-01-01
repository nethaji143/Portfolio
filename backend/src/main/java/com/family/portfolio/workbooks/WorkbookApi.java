package com.family.portfolio.workbooks;

import com.family.portfolio.account.Accounts;
import com.family.portfolio.finance.FinanceService;
import com.family.portfolio.shared.ApiErrors;
import java.io.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.apache.poi.openxml4j.util.ZipSecureFile;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/workbooks")
public class WorkbookApi {
 private final FinanceService finance;private final Accounts accounts;
 private final Map<String,Preview> previews=new ConcurrentHashMap<>();
 private record Preview(long owner,Instant expiry,String currency,List<FinanceService.Input> rows){}
 public void forgetOwner(long id){previews.entrySet().removeIf(e->e.getValue().owner()==id);}
 public record Confirm(String previewId){}
 public WorkbookApi(FinanceService finance,Accounts accounts){this.finance=finance;this.accounts=accounts;ZipSecureFile.setMaxEntrySize(30_000_000);ZipSecureFile.setMaxTextSize(10_000_000);}
 @GetMapping("/export") public ResponseEntity<byte[]> export(@RequestHeader(value="Authorization",required=false) String a,@RequestParam(defaultValue="template")String mode,@RequestParam(required=false) List<String> modules,@RequestParam(required=false) List<String> fields){
  var m=accounts.auth(a);if(!Set.of("template","data").contains(mode))throw ApiErrors.bad("Invalid export type");
  var chosen=modules==null?FinanceService.MODULES:modules.stream().distinct().map(FinanceService::spec).toList();
  try(var wb=new XSSFWorkbook();var out=new ByteArrayOutputStream()){
   var rows=mode.equals("data")?finance.list(m,"mine",null):List.<Map<String,Object>>of();
   for(var module:chosen){Sheet sh=wb.createSheet(module.key());List<String> headers=new ArrayList<>(List.of("label","provider"));for(var f:module.fields())headers.add(f.key());if(mode.equals("data")){headers.add("currency");headers.addAll(List.of("currentValue","investedCalculated","profitLoss","profitLossPercent"));}
    if(fields!=null){headers.removeIf(h->!fields.contains(h));if(headers.isEmpty())continue;}
    Row h=sh.createRow(0);for(int j=0;j<headers.size();j++){h.createCell(j).setCellValue(headers.get(j));sh.setColumnWidth(j,6000);}sh.createFreezePane(0,1);
    int n=1;for(var item:rows){if(!module.key().equals(item.get("module")))continue;Row row=sh.createRow(n++);Map<?,?> data=(Map<?,?>)item.get("data"),calc=(Map<?,?>)item.get("calculated");
     for(int j=0;j<headers.size();j++){String k=headers.get(j);Object v=switch(k){case "label","provider","currency"->item.get(k);case "investedCalculated"->calc.get("invested");case "currentValue","profitLoss","profitLossPercent"->calc.get(k);default->data.get(k);};if(v!=null)row.createCell(j).setCellValue(v.toString());}
    }
   }
   if(wb.getNumberOfSheets()==0)throw ApiErrors.bad("Choose modules");
   wb.write(out);accounts.audit(m.id(),"WORKBOOK_EXPORT",mode);
   return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=portfolio-"+mode+".xlsx").contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")).body(out.toByteArray());
  }catch(IOException e){throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,"Workbook export failed");}
 }
 static String cell(Row row,int col){
  Cell c=row.getCell(col,Row.MissingCellPolicy.RETURN_BLANK_AS_NULL);if(c==null)return "";
  return switch(c.getCellType()){case STRING->c.getStringCellValue().strip();case NUMERIC->DateUtil.isCellDateFormatted(c)?c.getLocalDateTimeCellValue().toLocalDate().toString():java.math.BigDecimal.valueOf(c.getNumericCellValue()).stripTrailingZeros().toPlainString();case BOOLEAN->Boolean.toString(c.getBooleanCellValue());default->throw ApiErrors.bad("Formula/error cells not allowed; paste values");};
 }
 @PostMapping(value="/preview",consumes=MediaType.MULTIPART_FORM_DATA_VALUE) public Map<String,Object> preview(@RequestHeader(value="Authorization",required=false)String a,@RequestParam("file") MultipartFile file){
  long owner=accounts.auth(a).id();if(file.isEmpty()||file.getSize()>5_000_000)throw ApiErrors.bad("Select XLSX under 5 MB");
  List<FinanceService.Input> valid=new ArrayList<>();List<String> errors=new ArrayList<>();Set<String> seen=new HashSet<>();int count=0;
  try(var stream=file.getInputStream();var wb=new XSSFWorkbook(stream)){
   if(wb.getNumberOfSheets()>20)throw ApiErrors.bad("Too many sheets");
   for(Sheet sh:wb){FinanceService.Module module;try{module=FinanceService.spec(sh.getSheetName());}catch(Exception e){errors.add(sh.getSheetName()+": unsupported sheet; use template");continue;}
    Row h=sh.getRow(0);if(h==null){errors.add(sh.getSheetName()+": missing header");continue;}Map<Integer,String> columns=new LinkedHashMap<>();Set<String> allowed=new HashSet<>(List.of("label","provider"));module.fields().forEach(f->allowed.add(f.key()));
    for(int j=0;j<h.getLastCellNum();j++){String k=cell(h,j);if(allowed.contains(k)){if(columns.containsValue(k))throw ApiErrors.bad("Duplicate header");columns.put(j,k);}}
    if(!columns.containsValue("label")||module.fields().stream().anyMatch(f->f.required()&&!columns.containsValue(f.key()))){errors.add(sh.getSheetName()+": required headers missing; use template");continue;}
    for(int n=1;n<=sh.getLastRowNum();n++){Row row=sh.getRow(n);if(row==null)continue;if(++count>1000)throw ApiErrors.bad("Maximum 1000 rows");
     try{Map<String,Object> d=new LinkedHashMap<>();for(var c:columns.entrySet()){String v=cell(row,c.getKey());if(!v.isEmpty())d.put(c.getValue(),v);}if(d.isEmpty())continue;
      String label=FinanceService.str(d.remove("label")),provider=FinanceService.str(d.remove("provider"));
      var i=FinanceService.validate(new FinanceService.Input(module.key(),label,provider,d));
      if(!seen.add(finance.encode(i)))throw ApiErrors.bad("Duplicate row in workbook");
      valid.add(i);
     }catch(Exception e){errors.add(sh.getSheetName()+" row "+(n+1)+": invalid or duplicate input");}
    }
   }
  }catch(ResponseStatusException e){throw e;}catch(Exception e){throw ApiErrors.bad("Unreadable XLSX. Export the app template and paste values.");}
  var existing=finance.list(accounts.auth(a),"mine",null);
  Set<String> keys=new HashSet<>();for(var item:existing)keys.add(item.get("module")+"|"+item.get("label")+"|"+item.get("provider"));
  valid.removeIf(i->{if(keys.contains(i.module()+"|"+i.label()+"|"+i.provider())){errors.add(i.module()+": existing matching label/provider skipped");return true;}return false;});
  previews.entrySet().removeIf(e->e.getValue().expiry().isBefore(Instant.now())||e.getValue().owner()==owner);
  if(previews.size()>=100)throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
  String id=UUID.randomUUID().toString(),currency=accounts.currency(owner);
  previews.put(id,new Preview(owner,Instant.now().plusSeconds(600),currency,List.copyOf(valid)));
  return Map.of("previewId",id,"rows",valid,"errors",errors,"currency",currency,"expiresInSeconds",600);
 }
 @PostMapping("/confirm") public Map<String,Integer> confirm(@RequestHeader(value="Authorization",required=false)String a,@RequestBody Confirm c){
  long owner=accounts.auth(a).id();Preview p=previews.get(c.previewId());if(p==null||p.owner()!=owner||p.expiry().isBefore(Instant.now())||!p.currency().equals(accounts.currency(owner)))throw ApiErrors.bad("Preview expired or profile changed");
  if(!previews.remove(c.previewId(),p))throw ApiErrors.bad("Preview already committed");
  int count=finance.importItems(owner,p.rows());accounts.audit(owner,"WORKBOOK_IMPORT",Integer.toString(count));return Map.of("imported",count);
 }
}

package com.family.portfolio;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
@SpringBootApplication
@org.springframework.scheduling.annotation.EnableScheduling
public class PortfolioApplication {
 public static void main(String[] args){
   if(args.length>0&&args[0].equals("--backup-safety")){
     com.family.portfolio.account.BackupSafetyCli.run(args);return;
   }
   SpringApplication.run(PortfolioApplication.class,args);
 }
}

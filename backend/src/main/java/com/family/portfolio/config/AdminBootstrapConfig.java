package com.family.portfolio.config;

import com.family.portfolio.account.Accounts;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class AdminBootstrapConfig {
 private final Accounts accounts;

 public AdminBootstrapConfig(Accounts accounts){this.accounts=accounts;}

 @Bean ApplicationRunner bootstrap(){return args->accounts.ensureAdmin();}
}

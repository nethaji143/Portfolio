package com.family.portfolio.config;

import io.swagger.v3.oas.models.*;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.*;
import org.springframework.context.annotation.*;

@Configuration
class OpenApiConfig {
 @Bean OpenAPI portfolioOpenApi(){return new OpenAPI().info(new Info().title("Portfolio API").version("0.5.0").description("Private family portfolio API with owner-private Life Planner. Sign in at POST /api/login and enter the returned bearer token."))
  .components(new Components().addSecuritySchemes("bearer",new SecurityScheme().type(SecurityScheme.Type.HTTP).scheme("bearer")))
  .addSecurityItem(new SecurityRequirement().addList("bearer"));}
}

package com.family.portfolio;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import org.springframework.stereotype.Component;
import io.swagger.v3.oas.models.*;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.*;
import org.springframework.context.annotation.*;

@Configuration
class ApiDocumentation {
 @Bean OpenAPI portfolioOpenApi(){return new OpenAPI().info(new Info().title("Portfolio API").version("0.5.0").description("Private family portfolio API with owner-private Life Planner. Sign in at POST /api/login and enter the returned bearer token."))
  .components(new Components().addSecuritySchemes("bearer",new SecurityScheme().type(SecurityScheme.Type.HTTP).scheme("bearer")))
  .addSecurityItem(new SecurityRequirement().addList("bearer"));}
}
@Component
public class SecurityConfig implements Filter {
 @Override public void doFilter(ServletRequest request,ServletResponse response,FilterChain chain)throws IOException,ServletException{
  HttpServletResponse r=(HttpServletResponse)response;HttpServletRequest q=(HttpServletRequest)request;
  r.setHeader("X-Content-Type-Options","nosniff");r.setHeader("X-Frame-Options","DENY");r.setHeader("Referrer-Policy","no-referrer");
  r.setHeader("Permissions-Policy","camera=(), microphone=(), geolocation=()");
  if(!q.getRequestURI().startsWith("/swagger-ui")&&!q.getRequestURI().startsWith("/v3/api-docs"))r.setHeader("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  if(q.getRequestURI().startsWith("/api/"))r.setHeader("Cache-Control","no-store");
  chain.doFilter(request,response);
 }
}

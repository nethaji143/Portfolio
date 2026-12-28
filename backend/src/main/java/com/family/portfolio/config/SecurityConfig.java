package com.family.portfolio.config;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import org.springframework.stereotype.Component;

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

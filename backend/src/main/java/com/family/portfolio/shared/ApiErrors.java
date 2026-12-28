package com.family.portfolio.shared;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public final class ApiErrors {
 private ApiErrors(){}
 public static ResponseStatusException bad(String message){return new ResponseStatusException(HttpStatus.BAD_REQUEST,message);}
 public static ResponseStatusException fail(HttpStatus status,String message){return new ResponseStatusException(status,message);}
}

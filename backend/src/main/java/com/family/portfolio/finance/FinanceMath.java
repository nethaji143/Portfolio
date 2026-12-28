package com.family.portfolio.finance;

import java.math.*;

public final class FinanceMath {
 private FinanceMath(){}
 static final BigDecimal HUNDRED=BigDecimal.valueOf(100);
 static final MathContext MC=MathContext.DECIMAL128;
 public static BigDecimal money(BigDecimal n){return n.setScale(2,RoundingMode.HALF_UP);}
 public static BigDecimal value(BigDecimal quantity,BigDecimal price){return money(quantity.multiply(price,MC));}
 public static BigDecimal profit(BigDecimal current,BigDecimal invested){return money(current.subtract(invested));}
 public static BigDecimal percent(BigDecimal profit,BigDecimal invested){return invested.signum()==0?null:profit.multiply(HUNDRED).divide(invested,2,RoundingMode.HALF_UP);}
 public static BigDecimal monthlyRate(BigDecimal percent,String period){return percent.divide(HUNDRED,MC).divide("ANNUAL".equals(period)?BigDecimal.valueOf(12):BigDecimal.ONE,MC);}
 public static BigDecimal emi(BigDecimal principal,BigDecimal monthly,int months){
  if(months<1||months>600)throw new IllegalArgumentException("Months must be 1–600");
  if(monthly.signum()==0)return money(principal.divide(BigDecimal.valueOf(months),MC));
  BigDecimal power=BigDecimal.ONE.add(monthly).pow(months,MC);
  return money(principal.multiply(monthly,MC).multiply(power,MC).divide(power.subtract(BigDecimal.ONE),MC));
 }
}

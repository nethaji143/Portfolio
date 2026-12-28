package com.family.portfolio.finance;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class FinanceMathTest {
    private BigDecimal d(String value) { return new BigDecimal(value); }
    @Test void valueAndProfit() {
        assertEquals(d("300.00"), FinanceMath.value(d("2"), d("150")));
        assertEquals(d("100.00"), FinanceMath.profit(d("300"), d("200")));
        assertEquals(d("50.00"), FinanceMath.percent(d("100"), d("200")));
        assertNull(FinanceMath.percent(d("100"), d("0")));
    }
    @Test void zeroRateAndAnnualConversion() {
        assertEquals(d("100.00"), FinanceMath.emi(d("1200"), d("0"), 12));
        assertEquals(0, FinanceMath.monthlyRate(d("12"), "ANNUAL").compareTo(d("0.01")));
        assertEquals(d("106.62"), FinanceMath.emi(d("1200"), d("0.01"), 12));
        assertThrows(IllegalArgumentException.class, () -> FinanceMath.emi(d("1200"), d("0.01"), 0));
    }
}

package com.family.portfolio.account;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.server.ResponseStatusException;

class TrustedProxyFilterTest {
    private static final String PROXY = "172.30.250.2";
    private MockHttpServletRequest request(String peer, String... values) {
        var request = new MockHttpServletRequest("POST", "/api/login");
        request.setRemoteAddr(peer);
        request.addHeader("X-Forwarded-For", "198.51.100.200");
        for (String value : values) request.addHeader(TrustedProxyFilter.CLIENT_IP, value);
        return request;
    }
    private String address(TrustedProxyFilter filter, MockHttpServletRequest request) throws Exception {
        var result = new AtomicReference<String>();
        filter.doFilter(request, new MockHttpServletResponse(),
            (req, res) -> result.set(req.getRemoteAddr()));
        return result.get();
    }
    @Test void acceptsOnlyExactTrustedPeerAndSingleLiteral() throws Exception {
        var filter = new TrustedProxyFilter(PROXY);
        assertEquals("198.51.100.7", address(filter, request(PROXY, "198.51.100.7")));
        assertEquals("2001:db8::1", address(filter, request(PROXY, "2001:0db8:0000:0:0:0:0:1")));
        assertEquals("172.30.250.3", address(filter, request("172.30.250.3", "198.51.100.7")));
        assertEquals(PROXY, address(filter, request(PROXY, "198.51.100.7", "198.51.100.8")));
        assertEquals(PROXY, address(filter, request(PROXY, "198.51.100.7, 198.51.100.8")));
        assertEquals(PROXY, address(filter, request(PROXY, "example.com")));
        assertEquals(PROXY, address(filter, request(PROXY)));
        assertEquals(PROXY, address(new TrustedProxyFilter(""), request(PROXY, "198.51.100.7")));
        assertThrows(IllegalArgumentException.class, () -> new TrustedProxyFilter("172.30.250.0/28"));
    }
    @Test void loginAndSignupBucketsCannotBeEvadedAndSeparateClientsDoNotShare() throws Exception {
        var filter = new TrustedProxyFilter(PROXY);
        var accounts = new Accounts(mock(JdbcTemplate.class));
        for (String prefix : List.of("ip:", "send:", "verify:", "google:")) {
            for (int i=0; i<10; i++)
                accounts.limit(prefix + address(filter, request("198.51.100.9", "203.0.113."+(i+1))));
            var limited=assertThrows(ResponseStatusException.class, () ->
                accounts.limit(prefix + address(filter, request("198.51.100.9", "203.0.113.11"))));
            assertEquals(429, limited.getStatusCode().value());
            for (int i=0; i<10; i++) accounts.limit(prefix + address(filter, request(PROXY, "198.51.100.10")));
            assertThrows(ResponseStatusException.class, () -> accounts.limit(prefix + address(filter, request(PROXY, "198.51.100.10"))));
            assertDoesNotThrow(() -> accounts.limit(prefix + address(filter, request(PROXY, "198.51.100.11"))));
        }
    }
}

package com.family.portfolio.account;

import com.google.common.net.InetAddresses;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Enumeration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Only the explicitly configured Caddy peer may supply our single client-IP header. */
@Component
public class TrustedProxyFilter extends OncePerRequestFilter {
    static final String CLIENT_IP = "X-Portfolio-Client-IP";
    private final String trusted;

    public TrustedProxyFilter(@Value("${PORTFOLIO_TRUSTED_PROXY_IP:}") String configured) {
        trusted = configured.isBlank() ? null : canonical(configured);
        if (!configured.isBlank() && trusted == null)
            throw new IllegalArgumentException("PORTFOLIO_TRUSTED_PROXY_IP must be a single IP literal");
    }

    private static String canonical(String value) {
        if (value == null || value.length() > 45 || !InetAddresses.isInetAddress(value)) return null;
        return InetAddresses.toAddrString(InetAddresses.forString(value));
    }

    @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
            FilterChain chain) throws ServletException, IOException {
        String peer = canonical(request.getRemoteAddr());
        if (trusted != null && trusted.equals(peer)) {
            Enumeration<String> headers = request.getHeaders(CLIENT_IP);
            if (headers != null && headers.hasMoreElements()) {
                String client = canonical(headers.nextElement());
                if (client != null && !headers.hasMoreElements()) {
                    chain.doFilter(new HttpServletRequestWrapper(request) {
                        @Override public String getRemoteAddr() { return client; }
                    }, response);
                    return;
                }
            }
        }
        // Missing, malformed, multiple or untrusted header: use the socket peer.
        chain.doFilter(request, response);
    }
}

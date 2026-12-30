package com.kattainterior.app;

import static org.junit.Assert.assertEquals;

import com.kattainterior.app.LinkRules.Action;
import org.junit.Test;

public class LinkRulesTest {

    private static Action page(String scheme, String host, String path) {
        return LinkRules.decide(scheme, host, path, true);
    }

    @Test
    public void shopPagesStayInTheApp() {
        assertEquals(Action.STAY, page("https", "www.kattainterior.in", "/shop"));
        assertEquals(Action.STAY, page("https", "www.kattainterior.in", "/admin"));
        assertEquals(Action.STAY, page("blob", null, null));
    }

    @Test
    public void otherWebsitesOpenOutside() {
        assertEquals(Action.OPEN_OUTSIDE, page("https", "wa.me", "/91"));
        assertEquals(Action.OPEN_OUTSIDE, page("https", "www.kattainterior.in.evil.example", "/"));
        assertEquals(Action.OPEN_OUTSIDE, page("http", "www.kattainterior.in", "/"));
    }

    @Test
    public void paymentFormStaysButPaymentAppsOpen() {
        assertEquals(Action.STAY, LinkRules.decide("https", "api.razorpay.com", "/v1/checkout", false));
        assertEquals(Action.OPEN_OUTSIDE, LinkRules.decide("upi", "pay", null, false));
        assertEquals(Action.OPEN_OUTSIDE, LinkRules.decide("intent", "pay", null, false));
        assertEquals(Action.OPEN_OUTSIDE, page("tel", null, null));
    }

    @Test
    public void unknownKindsAreIgnored() {
        assertEquals(Action.IGNORE, page("file", null, "/etc/hosts"));
        assertEquals(Action.IGNORE, page("content", "media", "/1"));
        assertEquals(Action.IGNORE, page(null, null, null));
    }

    @Test
    public void specialAddresses() {
        assertEquals(Action.RETRY, page("https", "localhost", "/app-retry"));
        assertEquals(Action.IGNORE, page("https", "localhost", "/other"));
        assertEquals(Action.GOOGLE_SIGN_IN, page("https", "www.kattainterior.in", "/api/auth/google"));
    }
}

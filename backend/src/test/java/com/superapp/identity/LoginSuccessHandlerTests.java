package com.superapp.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import java.util.List;
import java.util.Map;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;

class LoginSuccessHandlerTests {

	private final LoginSuccessHandler handler = new LoginSuccessHandler(mock(AppUserRepository.class));

	private final MockHttpServletRequest request = new MockHttpServletRequest();

	private final MockHttpServletResponse response = new MockHttpServletResponse();

	private final OAuth2AuthenticationToken authentication = new OAuth2AuthenticationToken(
			new DefaultOAuth2User(AuthorityUtils.NO_AUTHORITIES, Map.of("sub", "s-1", "email", "an@example.com"), "sub"),
			List.of(), "google");

	@Test
	void aLoginStartedFromAMailLinkIsRestrictedAndSentToTheAnswerPage() throws Exception {
		request.setCookies(new Cookie(LoginSuccessHandler.MAIL_LOGIN_COOKIE, "1"));

		handler.onAuthenticationSuccess(request, response, authentication);

		assertThat(request.getSession().getAttribute(RestrictedSessionFilter.ATTRIBUTE)).isEqualTo(true);
		assertThat(response.getRedirectedUrl()).isEqualTo("/ledger/rsvp");
		assertThat(response.getCookie(LoginSuccessHandler.MAIL_LOGIN_COOKIE).getMaxAge()).isZero();
	}

	@Test
	void aNormalLoginLiftsTheRestriction() throws Exception {
		request.getSession().setAttribute(RestrictedSessionFilter.ATTRIBUTE, true);

		handler.onAuthenticationSuccess(request, response, authentication);

		assertThat(request.getSession().getAttribute(RestrictedSessionFilter.ATTRIBUTE)).isNull();
		assertThat(response.getRedirectedUrl()).isEqualTo("/ledger");
	}

}

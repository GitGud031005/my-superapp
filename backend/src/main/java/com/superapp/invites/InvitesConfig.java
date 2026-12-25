package com.superapp.invites;

import java.time.Clock;
import java.time.ZoneId;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.CsrfConfigurer;
import org.springframework.security.config.annotation.web.configurers.RequestCacheConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.NullSecurityContextRepository;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(InvitesProperties.class)
class InvitesConfig {

	/**
	 * The send script has no Google session. Each endpoint checks the shared key itself, before it touches the database,
	 * so no cookie carries any authority here and CSRF does not apply. The answer endpoints ({@code /api/invites/rsvp/**})
	 * are not listed: they need the Google session and go through the main chain.
	 */
	@Bean
	@Order(1)
	SecurityFilterChain invitesSecurityFilterChain(HttpSecurity http) {
		http
			.securityMatcher("/api/invites/outbox", "/api/invites/outbox/**", "/api/invites/preview")
			.authorizeHttpRequests((requests) -> requests.anyRequest().permitAll())
			.csrf(CsrfConfigurer::disable)
			.sessionManagement((sessions) -> sessions.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
			.securityContext((context) -> context.securityContextRepository(new NullSecurityContextRepository()))
			.requestCache(RequestCacheConfigurer::disable);
		return http.build();
	}

	@Bean
	Clock inviteClock() {
		return Clock.system(ZoneId.of("Asia/Ho_Chi_Minh"));
	}

}

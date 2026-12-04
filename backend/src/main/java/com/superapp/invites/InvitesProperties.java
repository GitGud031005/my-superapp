package com.superapp.invites;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("invites")
record InvitesProperties(String secret, String publicUrl) {

}

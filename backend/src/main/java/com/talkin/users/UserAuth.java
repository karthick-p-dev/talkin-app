package com.talkin.users;

import jakarta.persistence.*;

/**
 * One row per auth method per user.
 * provider = "email", "google", "meta"
 * providerIdentifier = email address (email), Google sub, Meta user id
 * secretHash = BCrypt hash for email provider only; null for OAuth providers
 */
@Entity
@Table(name = "user_auth", uniqueConstraints = {
        @UniqueConstraint(name = "uq_user_auth_provider", columnNames = {"provider", "provider_identifier"})
})
public class UserAuth {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false, length = 30)
    private String provider;

    @Column(name = "provider_identifier", nullable = false, length = 255)
    private String providerIdentifier;

    // BCrypt hash for email provider; null for OAuth
    @Column(name = "secret_hash")
    private String secretHash;

    protected UserAuth() {}

    public UserAuth(User user, String provider, String providerIdentifier, String secretHash) {
        this.user               = user;
        this.provider           = provider;
        this.providerIdentifier = providerIdentifier;
        this.secretHash         = secretHash;
    }

    public Long   getId()                 { return id; }
    public User   getUser()               { return user; }
    public String getProvider()           { return provider; }
    public String getProviderIdentifier() { return providerIdentifier; }
    public String getSecretHash()         { return secretHash; }
}

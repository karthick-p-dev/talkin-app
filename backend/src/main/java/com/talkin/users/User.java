package com.talkin.users;

import jakarta.persistence.*;

@Entity
@Table(name = "users", uniqueConstraints = {
        @UniqueConstraint(name = "uq_users_username", columnNames = "username")
})
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String username;

    // Nullable: OAuth users may not supply an email at sign-up
    @Column(length = 254)
    private String email;

    @Column(name = "display_name", length = 100)
    private String displayName;

    @Column(length = 20)
    private String gender;

    @Column(name = "birth_year")
    private Integer birthYear;

    @Column(length = 60)
    private String country;

    @Column(name = "native_lang", length = 10)
    private String nativeLang;

    // Comma-separated BCP-47 codes e.g. "en,es"
    @Column(name = "learning_langs", length = 100)
    private String learningLangs;

    @Column(length = 300)
    private String interests;

    @Column(length = 300)
    private String intro;

    @Column(name = "avatar_url")
    private String avatarUrl;

    @Column(name = "is_vip", nullable = false)
    private boolean vip = false;

    protected User() {}

    public User(String username, String email) {
        this.username = username;
        this.email    = email;
    }

    public Long    getId()           { return id; }
    public String  getUsername()     { return username; }
    public String  getEmail()        { return email; }
    public String  getDisplayName()  { return displayName; }
    public String  getGender()       { return gender; }
    public Integer getBirthYear()    { return birthYear; }
    public String  getCountry()      { return country; }
    public String  getNativeLang()   { return nativeLang; }
    public String  getLearningLangs(){ return learningLangs; }
    public String  getInterests()    { return interests; }
    public String  getIntro()        { return intro; }
    public String  getAvatarUrl()    { return avatarUrl; }
    public boolean isVip()           { return vip; }

    public void setDisplayName(String v)  { this.displayName  = v; }
    public void setGender(String v)       { this.gender       = v; }
    public void setBirthYear(Integer v)   { this.birthYear    = v; }
    public void setCountry(String v)      { this.country      = v; }
    public void setNativeLang(String v)   { this.nativeLang   = v; }
    public void setLearningLangs(String v){ this.learningLangs = v; }
    public void setInterests(String v)    { this.interests    = v; }
    public void setIntro(String v)        { this.intro        = v; }
    public void setAvatarUrl(String v)    { this.avatarUrl    = v; }
}

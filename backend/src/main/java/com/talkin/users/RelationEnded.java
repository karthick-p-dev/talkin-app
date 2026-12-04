package com.talkin.users;

/** Published when a follow is removed or a block is made between two users. */
public record RelationEnded(Long userA, Long userB) {}

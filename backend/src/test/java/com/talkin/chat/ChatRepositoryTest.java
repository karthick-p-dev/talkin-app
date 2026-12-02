package com.talkin.chat;

import com.talkin.users.User;
import com.talkin.users.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

@SpringBootTest
@Transactional
@DirtiesContext
class ChatRepositoryTest {

    @Autowired UserRepository users;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;
    @Autowired MessageRepository messages;

    @Test
    void savesConversationWithTwoMessagesAndLoadsThemInOrder() {
        Long alice = users.save(new User("alice4", "alice4@example.com")).getId();
        Long bob = users.save(new User("bob4", "bob4@example.com")).getId();

        Long convId = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(convId, alice));
        participants.save(new ConversationParticipant(convId, bob));

        Instant t0 = Instant.parse("2026-01-01T10:00:00Z");
        Message second = new Message(convId, bob, "hi alice");
        second.setSentAt(t0.plusSeconds(5));
        Message first = new Message(convId, alice, "hello bob");
        first.setSentAt(t0);
        messages.save(second);
        messages.save(first);

        List<Message> loaded = messages.findByConversationIdOrderBySentAtAscIdAsc(convId);
        assertEquals(List.of("hello bob", "hi alice"), loaded.stream().map(Message::getBody).toList());
        assertEquals(List.of(alice, bob), loaded.stream().map(Message::getSenderId).toList());
        assertEquals(2, participants.findByConversationId(convId).size());
        assertEquals(1, participants.findByUserId(alice).size());
    }
}

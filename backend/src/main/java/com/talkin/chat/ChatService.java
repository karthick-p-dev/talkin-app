package com.talkin.chat;

import com.talkin.media.Media;
import com.talkin.media.MediaRepository;
import com.talkin.media.MediaStore;
import com.talkin.users.FollowRepository;
import com.talkin.users.ModerationService;
import com.talkin.users.UserNotFoundException;
import com.talkin.users.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;

@Service
public class ChatService {

    public static class NotParticipantException extends RuntimeException {
        public NotParticipantException() { super("Not a participant of this conversation"); }
    }

    public static class BlockedException extends RuntimeException {
        public BlockedException() { super("You are blocked by this user"); }
    }

    public static class InvalidMessageException extends RuntimeException {
        public InvalidMessageException(String m) { super(m); }
    }

    public static class ApiException extends RuntimeException {
        private final HttpStatus status;
        private final String code;

        public ApiException(HttpStatus status, String code, String message) {
            super(message);
            this.status = status;
            this.code = code;
        }

        public HttpStatus getStatus() { return status; }
        public String getCode()       { return code; }
    }

    public record SendResult(Message message, boolean created) {}

    public static final Duration EDIT_WINDOW = Duration.ofMinutes(3);
    public static final int DEFAULT_PAGE = 30;
    public static final int MAX_PAGE = 100;
    private static final int MAX_BODY = 2000;
    private static final int MAX_CLIENT_ID = 36;

    private final ConversationParticipantRepository participants;
    private final MessageRepository messages;
    private final ModerationService moderation;
    private final UserRepository users;
    private final MessageReactionRepository reactions;
    private final MessageHiddenRepository hidden;
    private final TranslationCacheRepository translations;
    private final PresenceService presence;
    private final ChatEvents events;
    private final Clock clock;
    private final FollowRepository follows;
    private final int strangerLimit;
    private final MediaRepository mediaRows;
    private final MediaStore mediaStore;

    public static final java.util.Set<String> REACTION_KINDS = java.util.Set.of("heart", "laugh", "wow", "sad", "thumbs_up");

    public ChatService(ConversationParticipantRepository participants, MessageRepository messages,
                       ModerationService moderation, UserRepository users, MessageReactionRepository reactions,
                       MessageHiddenRepository hidden, TranslationCacheRepository translations,
                       PresenceService presence, ChatEvents events, Clock clock,
                       FollowRepository follows, @Value("${talkin.chat.stranger-limit:5}") int strangerLimit,
                       MediaRepository mediaRows, MediaStore mediaStore) {
        this.mediaRows = mediaRows;
        this.mediaStore = mediaStore;
        this.follows = follows;
        this.strangerLimit = strangerLimit;
        this.reactions = reactions;
        this.users = users;
        this.participants = participants;
        this.messages = messages;
        this.moderation = moderation;
        this.hidden = hidden;
        this.translations = translations;
        this.presence = presence;
        this.events = events;
        this.clock = clock;
    }

    public static class WaitingForReplyException extends RuntimeException {
        private final int limit;
        public WaitingForReplyException(int limit) {
            super("Wait for a reply before sending more messages");
            this.limit = limit;
        }
        public int getLimit() { return limit; }
    }

    /** Messages I may still send, or null when I am not limited in this chat. */
    public Integer sendLimitRemaining(Long userId, Long conversationId) {
        List<Long> others = othersIn(userId, conversationId);
        if (others.isEmpty()) return null;
        if (messages.existsByConversationIdAndSenderIdNot(conversationId, userId)) return null;
        if (others.stream().anyMatch(id -> follows.existsByFollowerIdAndFollowedId(id, userId))) return null;
        long sent = messages.countByConversationIdAndSenderId(conversationId, userId);
        return (int) Math.max(0, strangerLimit - sent);
    }

    static boolean withinWindow(Message m, Instant now) {
        return !now.isAfter(m.getSentAt().plus(EDIT_WINDOW));
    }

    public Message send(Long userId, Long conversationId, String body) {
        return send(userId, conversationId, body, null, null, null, null).message();
    }

    public SendResult send(Long userId, Long conversationId, String body, Long replyToId, String clientId) {
        return send(userId, conversationId, body, replyToId, clientId, null, null);
    }

    public SendResult send(Long userId, Long conversationId, String body, Long replyToId, String clientId,
                           String voiceId, String imageId) {
        return send(userId, conversationId, body, replyToId, clientId, voiceId, imageId, null, null);
    }

    public SendResult send(Long userId, Long conversationId, String body, Long replyToId, String clientId,
                           String voiceId) {
        return send(userId, conversationId, body, replyToId, clientId, voiceId, null, null, null);
    }

    public SendResult send(Long userId, Long conversationId, String body, Long replyToId, String clientId,
                           String voiceId, String originalBody, String originalLang) {
        return send(userId, conversationId, body, replyToId, clientId, voiceId, null, originalBody, originalLang);
    }

    public SendResult send(Long userId, Long conversationId, String body, Long replyToId, String clientId,
                           String voiceId, String imageId, String originalBody, String originalLang) {
        requireParticipant(userId, conversationId);
        boolean voice = voiceId != null && !voiceId.isBlank();
        boolean photo = imageId != null && !imageId.isBlank();
        boolean hasBody = body != null && !body.isBlank();
        if ((voice ? 1 : 0) + (photo ? 1 : 0) + (hasBody ? 1 : 0) > 1) {
            throw new InvalidMessageException("A message is text, a voice note or a photo, not more than one");
        }
        if (originalBody != null && originalBody.length() > TranslationService.MAX_TEXT) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "TOO_LONG", "originalBody is too long (max 1000 characters)");
        }
        if (originalLang != null && !originalLang.matches("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_LANG", "originalLang is not a language code");
        }
        if (clientId != null && clientId.length() > MAX_CLIENT_ID) throw new InvalidMessageException("clientId too long");
        if (clientId != null) {
            var dup = messages.findFirstByConversationIdAndSenderIdAndClientId(conversationId, userId, clientId);
            if (dup.isPresent()) return new SendResult(dup.get(), false);
        }
        List<Long> others = othersIn(userId, conversationId);
        for (Long id : others) {
            if (!users.existsActiveById(id)) throw new UserNotFoundException(id);
        }
        if (others.stream().anyMatch(id -> moderation.isBlocked(id, userId))) throw new BlockedException();
        if (!voice && !photo && (body == null || body.isBlank())) throw new InvalidMessageException("Message body is required");
        if (!voice && !photo && body.length() > MAX_BODY) throw new InvalidMessageException("Message is too long");
        Media upload = null;
        if (voice) {
            upload = mediaRows.findById(voiceId).orElse(null);
            if (upload == null || !userId.equals(upload.getOwnerId()) || upload.getAttachedTo() != null
                    || upload.getKind() != Media.Kind.AUDIO) {
                throw new ApiException(HttpStatus.FORBIDDEN, "INVALID_VOICE", "Not one of your unused voice uploads");
            }
        }
        if (photo) {
            upload = mediaRows.findById(imageId).orElse(null);
            if (upload == null || !userId.equals(upload.getOwnerId()) || upload.getAttachedTo() != null
                    || upload.getKind() != Media.Kind.IMAGE) {
                throw new ApiException(HttpStatus.FORBIDDEN, "INVALID_IMAGE", "Not one of your unused photo uploads");
            }
        }
        Integer left = sendLimitRemaining(userId, conversationId);
        if (left != null && left <= 0) {
            throw new WaitingForReplyException(strangerLimit);
        }
        if (replyToId != null) {
            Message target = messages.findById(replyToId).orElse(null);
            if (target == null || target.isCall() || !target.getConversationId().equals(conversationId)
                    || hidden.existsById(new MessageHidden.Key(replyToId, userId))) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_REPLY", "Cannot reply to that message");
            }
        }
        Message m = new Message(conversationId, userId, voice || photo ? null : body);
        if (photo) {
            m.setType("image");
            m.setImageId(imageId);
        }
        if (voice) {
            m.setType("voice");
            m.setVoiceId(voiceId);
        }
        m.setSentAt(clock.instant());
        m.setReplyToId(replyToId);
        m.setClientId(clientId);
        if (!voice && !photo && originalBody != null && !originalBody.isBlank()) {
            m.setOriginal(originalBody, originalLang == null ? null : originalLang.toLowerCase());
        }
        m = messages.save(m);
        if (upload != null) {
            upload.setAttachedTo(m.getId());
            mediaRows.save(upload);
        }
        for (Long id : others) {
            participants.findById(new ConversationParticipant.Key(conversationId, id)).ifPresent(p -> {
                if (p.getHiddenAt() != null) {
                    p.setHiddenAt(null);
                    participants.save(p);
                }
            });
        }
        presence.touch(userId);
        publish(ChatEvent.MESSAGE_NEW, conversationId, userId, others, Map.of("messageId", m.getId()));
        return new SendResult(m, true);
    }

    @Transactional
    public Message addCallLog(Long conversationId, Long callerId, Long callId, String endReason, long durationMs,
                              Instant at) {
        Message m = new Message(conversationId, callerId, null);
        m.setCall(callId, endReason, durationMs);
        m.setSentAt(at);
        m = messages.save(m);
        List<Long> all = participants.findByConversationId(conversationId).stream()
                .map(ConversationParticipant::getUserId).toList();
        for (Long id : all) {
            participants.findById(new ConversationParticipant.Key(conversationId, id)).ifPresent(p -> {
                if (p.getHiddenAt() != null) {
                    p.setHiddenAt(null);
                    participants.save(p);
                }
            });
        }
        publish(ChatEvent.MESSAGE_NEW, conversationId, callerId, all, Map.of("messageId", m.getId()));
        return m;
    }

    public List<Message> list(Long userId, Long conversationId, Long after) {
        return list(userId, conversationId, after, null, null);
    }

    public List<Message> list(Long userId, Long conversationId, Long after, Long before, Integer limit) {
        requireParticipant(userId, conversationId);
        int size = limit == null ? DEFAULT_PAGE : Math.max(1, Math.min(limit, MAX_PAGE));
        var page = PageRequest.of(0, size);
        if (after != null) return messages.pageAfter(conversationId, userId, after, page);
        List<Message> newestFirst = before != null
                ? messages.pageBefore(conversationId, userId, before, page)
                : messages.pageLatest(conversationId, userId, page);
        List<Message> out = new ArrayList<>(newestFirst);
        Collections.reverse(out);
        return out;
    }

    @Transactional
    public Message edit(Long userId, Long messageId, String body) {
        Message m = requireMessage(messageId);
        requireParticipant(userId, m.getConversationId());
        requireSender(userId, m);
        if ("voice".equals(m.getType()) || "image".equals(m.getType())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_EDITABLE", "Voice and photo messages cannot be edited");
        }
        if (m.isDeleted() || !"text".equals(m.getType())) throw new InvalidMessageException("Message cannot be edited");
        requireNotBlocked(userId, m.getConversationId());
        Instant now = clock.instant();
        if (!withinWindow(m, now)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "EDIT_WINDOW_CLOSED", "The 3 minute edit window is closed");
        }
        if (body == null || body.isBlank()) throw new InvalidMessageException("Message body is required");
        if (body.length() > MAX_BODY) throw new InvalidMessageException("Message is too long");
        m.setBody(body);
        m.setEditedAt(now);
        m.setOriginal(null, null);
        translations.deleteByMessageId(messageId);
        publish(ChatEvent.MESSAGE_EDITED, m.getConversationId(), userId,
                othersIn(userId, m.getConversationId()), Map.of("messageId", messageId));
        return m;
    }

    @Transactional
    public void delete(Long userId, Long messageId, String scope) {
        Message m = requireMessage(messageId);
        requireParticipant(userId, m.getConversationId());
        if ("me".equals(scope)) {
            var key = new MessageHidden.Key(messageId, userId);
            if (!hidden.existsById(key)) hidden.save(new MessageHidden(messageId, userId, clock.instant()));
            return;
        }
        if (!"everyone".equals(scope)) throw new InvalidMessageException("for must be everyone or me");
        if (m.isCall()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_DELETABLE", "Call messages can only be deleted for you");
        }
        requireSender(userId, m);
        if (m.isDeleted()) return;
        Instant now = clock.instant();
        if (!withinWindow(m, now)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "DELETE_WINDOW_CLOSED", "The 3 minute delete window is closed");
        }
        m.setBody(null);
        m.setDeletedAt(now);
        m.setOriginal(null, null);
        removeFile(m.getVoiceId());
        m.setVoiceId(null);
        removeFile(m.getImageId());
        m.setImageId(null);
        translations.deleteByMessageId(messageId);
        publish(ChatEvent.MESSAGE_DELETED, m.getConversationId(), userId,
                othersIn(userId, m.getConversationId()), Map.of("messageId", messageId));
    }

    private void removeFile(String id) {
        if (id == null) return;
        mediaRows.deleteById(id);
        try {
            mediaStore.delete(id);
        } catch (java.io.IOException e) {
            org.slf4j.LoggerFactory.getLogger(ChatService.class).warn("could not delete media file {}", id, e);
        }
    }

    public java.util.Map<Long, List<MessageReaction>> reactionsFor(List<Message> msgs) {
        if (msgs.isEmpty()) return java.util.Map.of();
        return reactions.findByMessageIdIn(msgs.stream().map(Message::getId).toList()).stream()
                .collect(java.util.stream.Collectors.groupingBy(MessageReaction::getMessageId));
    }

    @Transactional
    public void react(Long userId, Long messageId, String kind) {
        Message m = requireMessage(messageId);
        requireParticipant(userId, m.getConversationId());
        requireNotBlocked(userId, m.getConversationId());
        if (m.isCall()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_REACTABLE", "Call messages cannot be reacted to");
        }
        if (kind == null || !REACTION_KINDS.contains(kind)) throw new InvalidMessageException("Unknown reaction");
        var key = new MessageReaction.Key(messageId, userId);
        var existing = reactions.findById(key);
        if (existing.isPresent()) existing.get().setKind(kind);
        else reactions.save(new MessageReaction(messageId, userId, kind));
        publishReaction(m, userId, kind);
    }

    @Transactional
    public void unreact(Long userId, Long messageId) {
        Message m = requireMessage(messageId);
        requireParticipant(userId, m.getConversationId());
        reactions.deleteById(new MessageReaction.Key(messageId, userId));
        publishReaction(m, userId, null);
    }

    @Transactional
    public void markDelivered(Long userId, Long conversationId, Long upToId) {
        ConversationParticipant p = requireMine(userId, conversationId);
        if (upToId == null) throw new InvalidMessageException("upToId is required");
        requireInConversation(upToId, conversationId);
        presence.touch(userId);
        if (advanceDelivered(p, upToId)) publishReceipt(ChatEvent.RECEIPT_DELIVERED, p, userId, upToId);
    }

    @Transactional
    public void markRead(Long userId, Long conversationId) {
        markRead(userId, conversationId, null);
    }

    @Transactional
    public void markRead(Long userId, Long conversationId, Long upToId) {
        ConversationParticipant p = requireMine(userId, conversationId);
        Message latest = messages.findFirstByConversationIdOrderByIdDesc(conversationId).orElse(null);
        Message target = upToId == null ? latest : requireInConversation(upToId, conversationId);
        presence.touch(userId);
        Instant now = clock.instant();
        if (target == null) {
            p.setLastReadAt(now);
            return;
        }
        long upTo = target.getId();
        boolean deliveredMoved = advanceDelivered(p, upTo);
        if (p.getReadUpTo() == null || upTo > p.getReadUpTo()) p.setReadUpTo(upTo);
        Instant readAt = latest != null && latest.getId().equals(target.getId()) ? now : target.getSentAt();
        if (p.getLastReadAt() == null || readAt.isAfter(p.getLastReadAt())) p.setLastReadAt(readAt);
        if (deliveredMoved) publishReceipt(ChatEvent.RECEIPT_DELIVERED, p, userId, upTo);
        if (receiptsOn(userId, othersIn(userId, conversationId))) {
            publishReceipt(ChatEvent.RECEIPT_READ, p, userId, upTo);
        }
    }

    public void typing(Long userId, Long conversationId, boolean typing) {
        requireParticipant(userId, conversationId);
        requireNotBlocked(userId, conversationId);
        presence.touch(userId);
        publish(ChatEvent.TYPING, conversationId, userId, othersIn(userId, conversationId),
                Map.of("userId", userId, "typing", typing));
    }

    private boolean advanceDelivered(ConversationParticipant p, long upTo) {
        if (p.getDeliveredUpTo() != null && p.getDeliveredUpTo() >= upTo) return false;
        p.setDeliveredUpTo(upTo);
        return true;
    }

    private boolean receiptsOn(Long userId, List<Long> others) {
        boolean mine = users.findById(userId).map(com.talkin.users.User::isShowReadReceipts).orElse(true);
        return mine && users.findAllById(others).stream().anyMatch(com.talkin.users.User::isShowReadReceipts);
    }

    private void publishReceipt(String type, ConversationParticipant p, Long userId, Long upTo) {
        publish(type, p.getConversationId(), userId, othersIn(userId, p.getConversationId()),
                Map.of("userId", userId, "upToId", upTo));
    }

    private void publishReaction(Message m, Long userId, String kind) {
        Map<String, Object> data = new java.util.HashMap<>();
        data.put("messageId", m.getId());
        data.put("userId", userId);
        data.put("kind", kind);
        publish(ChatEvent.REACTION_CHANGED, m.getConversationId(), userId, othersIn(userId, m.getConversationId()), data);
    }

    private void publish(String type, Long conversationId, Long actorId, List<Long> recipients, Map<String, Object> data) {
        events.publish(new ChatEvent(type, conversationId, actorId, recipients, data));
    }

    private List<Long> othersIn(Long userId, Long conversationId) {
        return participants.findByConversationId(conversationId).stream()
                .map(ConversationParticipant::getUserId)
                .filter(id -> !id.equals(userId))
                .toList();
    }

    private Message requireMessage(Long id) {
        return messages.findById(id).orElseThrow(TranslationService.MessageNotFoundException::new);
    }

    private Message requireInConversation(Long messageId, Long conversationId) {
        return messages.findById(messageId).filter(m -> m.getConversationId().equals(conversationId))
                .orElseThrow(() -> new InvalidMessageException("Message is not in this conversation"));
    }

    private void requireSender(Long userId, Message m) {
        if (!m.getSenderId().equals(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_SENDER", "Only the sender can do this");
        }
    }

    private void requireNotBlocked(Long userId, Long conversationId) {
        if (othersIn(userId, conversationId).stream().anyMatch(id -> moderation.isBlocked(id, userId))) {
            throw new BlockedException();
        }
    }

    @Transactional
    public void setHidden(Long userId, Long conversationId, boolean hide) {
        ConversationParticipant p = requireMine(userId, conversationId);
        p.setHiddenAt(hide ? clock.instant() : null);
        participants.save(p);
    }

    private ConversationParticipant requireMine(Long userId, Long conversationId) {
        return participants.findById(new ConversationParticipant.Key(conversationId, userId))
                .orElseThrow(NotParticipantException::new);
    }

    private void requireParticipant(Long userId, Long conversationId) {
        if (!participants.existsById(new ConversationParticipant.Key(conversationId, userId))) {
            throw new NotParticipantException();
        }
    }
}

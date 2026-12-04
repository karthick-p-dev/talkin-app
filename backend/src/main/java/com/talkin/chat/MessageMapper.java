package com.talkin.chat;

import com.talkin.media.Media;
import com.talkin.media.MediaRepository;
import com.talkin.users.User;
import com.talkin.users.UserRepository;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Component
public class MessageMapper {

    public record ReactionView(Long userId, String kind) {}
    public record ReplyView(Long id, Long senderId, String senderName, String body, boolean deleted) {}
    public record VoiceView(String url, int durationMs) {}
    public record ImageView(String url, int width, int height) {}
    public record CallView(String endReason, long durationMs, boolean outgoing) {}
    public record MessageResponse(Long id, String body, Long senderId, Instant sentAt, String senderName,
                                  List<ReactionView> reactions, String clientId, ReplyView replyTo,
                                  Instant editedAt, boolean deleted, String status,
                                  boolean canEdit, boolean canDelete, VoiceView voice, CallView call, ImageView image,
                                  OriginalView original) {}
    public record OriginalView(String body, String lang) {}

    private static final int QUOTE_CHARS = 100;

    private final UserRepository users;
    private final MessageRepository messages;
    private final MessageReactionRepository reactions;
    private final ConversationParticipantRepository participants;
    private final MediaRepository mediaRows;
    private final Clock clock;

    public MessageMapper(UserRepository users, MessageRepository messages, MessageReactionRepository reactions,
                         ConversationParticipantRepository participants, MediaRepository mediaRows, Clock clock) {
        this.mediaRows = mediaRows;
        this.users = users;
        this.messages = messages;
        this.reactions = reactions;
        this.participants = participants;
        this.clock = clock;
    }

    public List<MessageResponse> map(Long viewerId, List<Message> msgs) {
        if (msgs.isEmpty()) return List.of();
        Instant now = clock.instant();
        Map<Long, Message> replies = new HashMap<>();
        Set<Long> replyIds = msgs.stream().map(Message::getReplyToId).filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (!replyIds.isEmpty()) messages.findAllById(replyIds).forEach(r -> replies.put(r.getId(), r));

        Set<Long> userIds = new HashSet<>();
        msgs.forEach(m -> userIds.add(m.getSenderId()));
        replies.values().forEach(r -> userIds.add(r.getSenderId()));
        userIds.add(viewerId);
        Map<Long, User> byId = new HashMap<>();
        users.findAllById(userIds).forEach(u -> byId.put(u.getId(), u));

        Map<String, Media> voices = new HashMap<>();
        List<String> voiceIds = msgs.stream().map(Message::getVoiceId).filter(Objects::nonNull).toList();
        if (!voiceIds.isEmpty()) mediaRows.findAllById(voiceIds).forEach(v -> voices.put(v.getId(), v));

        Map<String, Media> images = new HashMap<>();
        List<String> imageIds = msgs.stream().map(Message::getImageId).filter(Objects::nonNull).toList();
        if (!imageIds.isEmpty()) mediaRows.findAllById(imageIds).forEach(v -> images.put(v.getId(), v));

        Map<Long, List<MessageReaction>> rs = reactions
                .findByMessageIdIn(msgs.stream().map(Message::getId).toList()).stream()
                .collect(Collectors.groupingBy(MessageReaction::getMessageId));

        Map<Long, ConversationParticipant> otherByConv = new HashMap<>();
        for (Long cid : msgs.stream().map(Message::getConversationId).collect(Collectors.toSet())) {
            participants.findByConversationId(cid).stream()
                    .filter(p -> !p.getUserId().equals(viewerId)).findFirst()
                    .ifPresent(p -> otherByConv.put(cid, p));
        }
        otherByConv.values().forEach(p -> {
            if (!byId.containsKey(p.getUserId())) users.findById(p.getUserId()).ifPresent(u -> byId.put(u.getId(), u));
        });
        User me = byId.get(viewerId);

        List<MessageResponse> out = new ArrayList<>(msgs.size());
        for (Message m : msgs) {
            boolean mine = m.getSenderId().equals(viewerId);
            boolean open = mine && !m.isCall() && !m.isDeleted() && ChatService.withinWindow(m, now);
            String status = null;
            if (mine) {
                ConversationParticipant other = otherByConv.get(m.getConversationId());
                User otherUser = other == null ? null : byId.get(other.getUserId());
                status = statusOf(m, other, me, otherUser);
            }
            ReplyView reply = null;
            if (m.getReplyToId() != null) {
                Message r = replies.get(m.getReplyToId());
                if (r != null) {
                    String body = r.isDeleted() || r.getBody() == null ? null
                            : r.getBody().substring(0, Math.min(QUOTE_CHARS, r.getBody().length()));
                    reply = new ReplyView(r.getId(), r.getSenderId(), nameOf(byId.get(r.getSenderId())),
                            body, r.isDeleted());
                }
            }
            Media vm = m.isDeleted() || m.getVoiceId() == null ? null : voices.get(m.getVoiceId());
            VoiceView voice = vm == null ? null
                    : new VoiceView("/api/media/" + vm.getId(), vm.getDurationMs() == null ? 0 : vm.getDurationMs());
            Media im = m.isDeleted() || m.getImageId() == null ? null : images.get(m.getImageId());
            ImageView image = im == null ? null : new ImageView("/api/media/" + im.getId(), im.getWidth(), im.getHeight());
            out.add(new MessageResponse(m.getId(), m.isDeleted() ? null : m.getBody(), m.getSenderId(),
                    m.getSentAt(), nameOf(byId.get(m.getSenderId())),
                    rs.getOrDefault(m.getId(), List.of()).stream()
                            .map(r -> new ReactionView(r.getUserId(), r.getKind())).toList(),
                    m.getClientId(), reply, m.getEditedAt(), m.isDeleted(), status,
                    open && "text".equals(m.getType()), open, voice,
                    m.isCall() ? new CallView(m.getCallEndReason(),
                            m.getCallDurationMs() == null ? 0 : m.getCallDurationMs(), mine) : null, image,
                    mine && !m.isDeleted() && m.getOriginalBody() != null
                            ? new OriginalView(m.getOriginalBody(), m.getOriginalLang()) : null));
        }
        return out;
    }

    private static String statusOf(Message m, ConversationParticipant other, User me, User otherUser) {
        if (other == null) return "sent";
        long id = m.getId();
        boolean receipts = me != null && me.isShowReadReceipts() && otherUser != null && otherUser.isShowReadReceipts();
        if (receipts && other.getReadUpTo() != null && other.getReadUpTo() >= id) return "read";
        long delivered = Math.max(other.getDeliveredUpTo() == null ? 0 : other.getDeliveredUpTo(),
                other.getReadUpTo() == null ? 0 : other.getReadUpTo());
        return delivered >= id ? "delivered" : "sent";
    }

    private static String nameOf(User u) {
        if (u == null) return "Deleted user";
        return u.getDisplayName() == null || u.getDisplayName().isBlank() ? u.getUsername() : u.getDisplayName();
    }
}

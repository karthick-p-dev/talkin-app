package com.talkin.chat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.talkin.auth.JwtUtil;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.converter.MessageConverter;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketTransportRegistration;

import java.security.Principal;
import java.util.List;

@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    public static final String EVENTS_DESTINATION = "/user/queue/events";
    public static final String ROOMS_DESTINATION = "/user/queue/rooms";
    public static final String TYPING_DESTINATION = "/app/typing";
    public static final String CALL_SIGNAL_DESTINATION = "/app/call.signal";
    public static final String ROOM_SIGNAL_DESTINATION = "/app/room.signal";
    static final int MAX_FRAME_BYTES = 64 * 1024;
    static final long HEARTBEAT_MS = 20_000;

    private final JwtUtil jwt;
    private final ObjectMapper mapper;

    public WebSocketConfig(JwtUtil jwt, ObjectMapper mapper) {
        this.jwt = jwt;
        this.mapper = mapper;
    }

    record SocketUser(String name) implements Principal {
        @Override public String getName() { return name; }
    }

    @Bean(name = "wsScheduler")
    ThreadPoolTaskScheduler wsScheduler() {
        ThreadPoolTaskScheduler s = new ThreadPoolTaskScheduler();
        s.setPoolSize(2);
        s.setThreadNamePrefix("talkin-ws-");
        s.setRemoveOnCancelPolicy(true);
        return s;
    }

    @Bean
    org.springframework.boot.web.server.WebServerFactoryCustomizer<
            org.springframework.boot.web.embedded.tomcat.TomcatServletWebServerFactory> wsBufferCustomizer() {
        return factory -> factory.addContextCustomizers(ctx ->
                ctx.addParameter("org.apache.tomcat.websocket.textBufferSize", String.valueOf(MAX_FRAME_BYTES)));
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws").setAllowedOriginPatterns("*");
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/queue")
                .setHeartbeatValue(new long[]{HEARTBEAT_MS, HEARTBEAT_MS})
                .setTaskScheduler(wsScheduler());
        registry.setApplicationDestinationPrefixes("/app");
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void configureWebSocketTransport(WebSocketTransportRegistration registry) {
        registry.setMessageSizeLimit(MAX_FRAME_BYTES);
    }

    @Override
    public boolean configureMessageConverters(List<MessageConverter> converters) {
        MappingJackson2MessageConverter c = new MappingJackson2MessageConverter();
        c.setObjectMapper(mapper);
        converters.add(c);
        return false;
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                StompHeaderAccessor acc = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
                if (acc == null || acc.getCommand() == null) return message;
                StompCommand cmd = acc.getCommand();
                if (StompCommand.CONNECT.equals(cmd) || StompCommand.STOMP.equals(cmd)) {
                    acc.setUser(new SocketUser(String.valueOf(authenticate(acc.getFirstNativeHeader("Authorization")))));
                } else if (StompCommand.DISCONNECT.equals(cmd)) {
                    return message;
                } else if (acc.getUser() == null) {
                    throw new MessageDeliveryException("Not authenticated");
                } else if (StompCommand.SUBSCRIBE.equals(cmd)) {
                    if (!EVENTS_DESTINATION.equals(acc.getDestination())
                            && !ROOMS_DESTINATION.equals(acc.getDestination())) {
                        throw new MessageDeliveryException("Destination not allowed");
                    }
                } else if (StompCommand.SEND.equals(cmd)) {
                    if (!TYPING_DESTINATION.equals(acc.getDestination())
                            && !CALL_SIGNAL_DESTINATION.equals(acc.getDestination())
                            && !ROOM_SIGNAL_DESTINATION.equals(acc.getDestination())) {
                        throw new MessageDeliveryException("Destination not allowed");
                    }
                }
                return message;
            }
        });
    }

    private Long authenticate(String header) {
        if (header == null || header.isBlank()) throw new MessageDeliveryException("Missing token");
        String token = header.startsWith("Bearer ") ? header.substring(7) : header;
        try {
            return jwt.verify(token);
        } catch (RuntimeException e) {
            throw new MessageDeliveryException("Invalid token");
        }
    }
}

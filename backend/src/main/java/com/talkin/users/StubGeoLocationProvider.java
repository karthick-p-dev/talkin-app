package com.talkin.users;

import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.stereotype.Component;

import java.util.Optional;

@Component
@ConditionalOnMissingBean(value = GeoLocationProvider.class, ignored = StubGeoLocationProvider.class)
public class StubGeoLocationProvider implements GeoLocationProvider {
    @Override
    public Optional<GeoLocation> locate(String ip) {
        return Optional.empty();
    }
}

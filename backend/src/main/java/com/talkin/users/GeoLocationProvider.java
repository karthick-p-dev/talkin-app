package com.talkin.users;

import java.util.Optional;

public interface GeoLocationProvider {
    Optional<GeoLocation> locate(String ip);
}

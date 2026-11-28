package com.halesotech.NEWGEN.jobhub.config;

import com.halesotech.NEWGEN.jobhub.security.JwtAuthenticationFilter;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
@EnableWebSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthFilter;
    private final AuthenticationProvider authenticationProvider;

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(auth -> auth
                        // Auth endpoints (Open)
                        .requestMatchers("/api/auth/**").permitAll()

                        // Profiles (Role Specific)
                        .requestMatchers("/api/student/**").hasAuthority("STUDENT")
                        .requestMatchers("/api/employer/**").hasAuthority("HR")

                        // Jobs (GET is for everyone logged in, POST/PUT is HR/Admin)
                        .requestMatchers(HttpMethod.GET, "/api/jobs").hasAnyAuthority("STUDENT", "HR", "ADMIN")
                        .requestMatchers("/api/jobs/**").hasAnyAuthority("HR", "ADMIN")

                        // Applications (Students apply, HR updates status)
                        // We allow both here, and the Service layer handles the ownership check!
                        .requestMatchers("/api/applications/**").hasAnyAuthority("STUDENT", "HR")

                        // Saved Jobs (Students only)
                        .requestMatchers("/api/saved-jobs/**").hasAuthority("STUDENT")
                        // Add this line right after the .requestMatchers("/api/auth/**").permitAll()
                        .requestMatchers("/api/admin/**").hasAuthority("ADMIN")
                        // Any other request needs authentication
                        .anyRequest().authenticated()
                )
                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS)
                )
                .authenticationProvider(authenticationProvider)
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }
}
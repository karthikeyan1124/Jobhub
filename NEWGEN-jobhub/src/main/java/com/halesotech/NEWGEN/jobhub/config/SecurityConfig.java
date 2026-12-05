package com.halesotech.NEWGEN.jobhub.config;

import com.halesotech.NEWGEN.jobhub.security.JwtAuthenticationFilter;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig implements WebMvcConfigurer {

    private final JwtAuthenticationFilter jwtAuthFilter;
    private final AuthenticationProvider authenticationProvider;

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(auth -> auth
                        // Static frontend pages, assets, Auth, & free public job discovery endpoints
                        .requestMatchers(
                                "/",
                                "/*.html",
                                "/css/**",
                                "/js/**",
                                "/images/**",
                                "/cover-letter",
                                "/pricing",
                                "/recruiters",
                                "/learn",
                                "/help",
                                "/favicon.ico",
                                "/error",
                                "/api/auth/**",
                                "/api/support/**",
                                "/api/subscriptions/plans"
                        ).permitAll()

                        // Free public read access for verified job browsing
                        .requestMatchers(HttpMethod.GET, "/api/public/jobs", "/api/public/jobs/**", "/api/jobs", "/api/jobs/*", "/api/jobs/search/**", "/api/jobs/salary-histogram").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/jobs/*/report").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/careerfit/**").permitAll()

                        // Strict Role-Isolated APIs
                        .requestMatchers("/api/student/**", "/api/applications/apply/**", "/api/learning/**", "/api/ats/**", "/api/saved-jobs/**").hasRole("STUDENT")
                        .requestMatchers(HttpMethod.POST, "/api/applications/job/**").hasRole("STUDENT")
                        .requestMatchers(HttpMethod.GET, "/api/applications/my-applications").hasRole("STUDENT")

                        .requestMatchers("/api/employer/**", "/api/jobs/create/**").hasRole("EMPLOYER")
                        .requestMatchers(HttpMethod.GET, "/api/jobs/my-jobs", "/api/applications/job/**").hasRole("EMPLOYER")
                        .requestMatchers(HttpMethod.PUT, "/api/applications/*/status").hasRole("EMPLOYER")
                        .requestMatchers(HttpMethod.POST, "/api/jobs").hasRole("EMPLOYER")
                        .requestMatchers(HttpMethod.PUT, "/api/jobs/**").hasAnyRole("EMPLOYER", "ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/jobs/**").hasAnyRole("EMPLOYER", "ADMIN")

                        .requestMatchers("/api/admin/**").hasRole("ADMIN")

                        // Authenticated student/general endpoints
                        .requestMatchers("/api/ai/**").authenticated()
                        .requestMatchers("/api/payments/**").authenticated()
                        .requestMatchers("/api/subscriptions/**").authenticated()
                        .requestMatchers("/api/notifications/**").authenticated()
                        .requestMatchers("/api/files/**").authenticated()
                        .anyRequest().authenticated()
                )
                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS)
                )
                .authenticationProvider(authenticationProvider)
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration cfg = new CorsConfiguration();
        cfg.setAllowedOriginPatterns(List.of("*"));
        cfg.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        cfg.setAllowedHeaders(List.of("*"));
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", cfg);
        return source;
    }

    @Override
    public void addViewControllers(ViewControllerRegistry registry) {
        registry.addViewController("/").setViewName("forward:/index.html");
        registry.addViewController("/cover-letter").setViewName("forward:/cover-letter.html");
        registry.addViewController("/pricing").setViewName("forward:/pricing.html");
        registry.addViewController("/recruiters").setViewName("forward:/recruiter-home.html");
        registry.addViewController("/learn").setViewName("forward:/learn.html");
        registry.addViewController("/help").setViewName("forward:/help.html");
    }
}

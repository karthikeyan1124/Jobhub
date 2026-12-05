package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.entity.NotificationRecord;
import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.repository.NotificationRepository;
import com.halesotech.NEWGEN.jobhub.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;

    public NotificationRecord notifyUser(User user, String title, String message, String type, String linkUrl) {
        if (user == null) return null;
        return notificationRepository.save(NotificationRecord.builder()
                .user(user)
                .title(title)
                .message(message)
                .type(type)
                .linkUrl(linkUrl)
                .isRead(false)
                .build());
    }

    public List<NotificationRecord> getMyNotifications() {
        User user = getCurrentUser();
        return notificationRepository.findByUserOrderByCreatedAtDesc(user);
    }

    public long getUnreadCount() {
        return notificationRepository.countByUserAndIsReadFalse(getCurrentUser());
    }

    public NotificationRecord markAsRead(Long id) {
        User user = getCurrentUser();
        NotificationRecord rec = notificationRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Notification not found"));
        if (!rec.getUser().getId().equals(user.getId())) {
            throw new SecurityException("Not authorized.");
        }
        rec.setRead(true);
        return notificationRepository.save(rec);
    }

    public void markAllAsRead() {
        User user = getCurrentUser();
        List<NotificationRecord> all = notificationRepository.findByUserOrderByCreatedAtDesc(user);
        for (NotificationRecord r : all) {
            if (!r.isRead()) {
                r.setRead(true);
                notificationRepository.save(r);
            }
        }
    }

    private User getCurrentUser() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("User not found"));
    }
}

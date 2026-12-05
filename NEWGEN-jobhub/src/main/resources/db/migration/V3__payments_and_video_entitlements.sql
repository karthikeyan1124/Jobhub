-- V3: Payments, Video Entitlements, ATS Resume Unlock, Employer Metadata, and Extended Application Stages

ALTER TABLE student_profiles
    ADD COLUMN ats_unlocked BIT(1) NOT NULL DEFAULT b'0';

ALTER TABLE companies
    ADD COLUMN gstin VARCHAR(32) DEFAULT NULL,
    ADD COLUMN website VARCHAR(255) DEFAULT NULL,
    ADD COLUMN designation VARCHAR(120) DEFAULT NULL;

ALTER TABLE applications
    MODIFY COLUMN status ENUM('APPLIED', 'SHORTLISTED', 'INTERVIEW', 'OFFERED', 'REJECTED') NOT NULL;

CREATE TABLE IF NOT EXISTS payments (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    purpose VARCHAR(60) NOT NULL,
    reference_id VARCHAR(160) DEFAULT NULL,
    amount_paise INT NOT NULL,
    amount_inr INT NOT NULL,
    currency VARCHAR(16) NOT NULL DEFAULT 'INR',
    order_id VARCHAR(120) NOT NULL,
    razorpay_payment_id VARCHAR(160) DEFAULT NULL,
    razorpay_signature VARCHAR(255) DEFAULT NULL,
    status VARCHAR(40) NOT NULL,
    mode VARCHAR(40) NOT NULL,
    created_at DATETIME(6) DEFAULT NULL,
    updated_at DATETIME(6) DEFAULT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_payments_order_id (order_id),
    KEY idx_payments_user (user_id),
    CONSTRAINT fk_payments_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS video_entitlements (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    job_id BIGINT DEFAULT NULL,
    video_key VARCHAR(160) NOT NULL,
    payment_id BIGINT DEFAULT NULL,
    unlocked_at DATETIME(6) DEFAULT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_video_ent_user_key (user_id, video_key),
    KEY idx_video_ent_user (user_id),
    CONSTRAINT fk_video_ent_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

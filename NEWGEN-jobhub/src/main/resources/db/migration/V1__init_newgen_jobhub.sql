-- V1: Initial schema for NEWGEN-jobhub (MySQL 8 + Hibernate validate compatible)

CREATE TABLE IF NOT EXISTS users (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) DEFAULT NULL,
    email VARCHAR(255) NOT NULL,
    enabled BIT(1) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    password VARCHAR(255) NOT NULL,
    role ENUM('STUDENT', 'HR', 'ADMIN') NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY UK_6dotkott2kjsp8vw4d0m25fb7 (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS student_profiles (
    id BIGINT NOT NULL AUTO_INCREMENT,
    city VARCHAR(255) DEFAULT NULL,
    education VARCHAR(255) DEFAULT NULL,
    experience VARCHAR(255) DEFAULT NULL,
    mobile_number VARCHAR(255) DEFAULT NULL,
    resume_url VARCHAR(255) DEFAULT NULL,
    skills VARCHAR(255) DEFAULT NULL,
    user_id BIGINT DEFAULT NULL,
    expected_salary INT DEFAULT NULL,
    experience_years INT DEFAULT NULL,
    preferred_locations VARCHAR(255) DEFAULT NULL,
    qualification VARCHAR(255) DEFAULT NULL,
    specialization VARCHAR(255) DEFAULT NULL,
    target_roles VARCHAR(255) DEFAULT NULL,
    work_mode_preference VARCHAR(255) DEFAULT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY UK_hlcwb2egnj8mj3e0mouse1lgy (user_id),
    CONSTRAINT FK32koy3tgqtaujxhfsn0b9pel2 FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS employer_profiles (
    id BIGINT NOT NULL AUTO_INCREMENT,
    company_description VARCHAR(255) DEFAULT NULL,
    company_location VARCHAR(255) DEFAULT NULL,
    company_name VARCHAR(255) NOT NULL,
    company_website VARCHAR(255) DEFAULT NULL,
    user_id BIGINT DEFAULT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY UK_jodnbq59inse5oqo0ge2om87l (user_id),
    CONSTRAINT FKniy318argyre8xh2n2qohss6a FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS jobs (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) DEFAULT NULL,
    description VARCHAR(4000) NOT NULL,
    experience_required VARCHAR(255) DEFAULT NULL,
    is_active BIT(1) NOT NULL,
    is_approved BIT(1) NOT NULL,
    job_type VARCHAR(255) NOT NULL,
    location VARCHAR(255) NOT NULL,
    salary VARCHAR(255) DEFAULT NULL,
    title VARCHAR(255) NOT NULL,
    employer_id BIGINT NOT NULL,
    applicant_count INT DEFAULT NULL,
    application_deadline DATE DEFAULT NULL,
    apply_url VARCHAR(1000) DEFAULT NULL,
    category VARCHAR(255) DEFAULT NULL,
    company_logo_url VARCHAR(255) DEFAULT NULL,
    company_name VARCHAR(255) DEFAULT NULL,
    dedupe_hash VARCHAR(255) DEFAULT NULL,
    employment_type VARCHAR(255) DEFAULT NULL,
    experience_max_years INT DEFAULT NULL,
    experience_min_years INT DEFAULT NULL,
    external_id VARCHAR(255) DEFAULT NULL,
    is_expired BIT(1) NOT NULL,
    is_internship BIT(1) NOT NULL,
    is_verified_employer BIT(1) NOT NULL,
    last_updated_at DATETIME(6) DEFAULT NULL,
    qualification VARCHAR(255) DEFAULT NULL,
    salary_max INT DEFAULT NULL,
    salary_min INT DEFAULT NULL,
    skills_required VARCHAR(1000) DEFAULT NULL,
    source_name VARCHAR(255) DEFAULT NULL,
    specialization VARCHAR(255) DEFAULT NULL,
    work_mode VARCHAR(255) DEFAULT NULL,
    PRIMARY KEY (id),
    KEY FKl3otvetpyn3n8b83eqtrp5l7i (employer_id),
    CONSTRAINT FKl3otvetpyn3n8b83eqtrp5l7i FOREIGN KEY (employer_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS applications (
    id BIGINT NOT NULL AUTO_INCREMENT,
    applied_at DATETIME(6) DEFAULT NULL,
    cover_letter VARCHAR(255) DEFAULT NULL,
    resume_url VARCHAR(255) DEFAULT NULL,
    status ENUM('APPLIED', 'SHORTLISTED', 'REJECTED') NOT NULL,
    job_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY UKrdhycd1y4yxvki1my933efvko (job_id, student_id),
    KEY FKam71qdmei4tyhyf881aat712w (student_id),
    CONSTRAINT FK65weib1lru9dkrbto5pv389vi FOREIGN KEY (job_id) REFERENCES jobs (id),
    CONSTRAINT FKam71qdmei4tyhyf881aat712w FOREIGN KEY (student_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS saved_jobs (
    id BIGINT NOT NULL AUTO_INCREMENT,
    saved_at DATETIME(6) DEFAULT NULL,
    job_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY UKb7demcs9pwbxgfdoms3pl5kdm (job_id, student_id),
    KEY FK8i383uv97vrsv5snh59ms88k3 (student_id),
    CONSTRAINT FK8i383uv97vrsv5snh59ms88k3 FOREIGN KEY (student_id) REFERENCES users (id),
    CONSTRAINT FKawvc9t3d3efu6ta6h30tb984t FOREIGN KEY (job_id) REFERENCES jobs (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS subscriptions (
    id BIGINT NOT NULL AUTO_INCREMENT,
    amount_inr INT DEFAULT NULL,
    created_at DATETIME(6) DEFAULT NULL,
    currency VARCHAR(255) DEFAULT NULL,
    expires_at DATETIME(6) DEFAULT NULL,
    plan_code VARCHAR(255) NOT NULL,
    plan_name VARCHAR(255) DEFAULT NULL,
    razorpay_order_id VARCHAR(255) DEFAULT NULL,
    razorpay_payment_id VARCHAR(255) DEFAULT NULL,
    razorpay_signature VARCHAR(255) DEFAULT NULL,
    status VARCHAR(255) NOT NULL,
    user_id BIGINT NOT NULL,
    target_key VARCHAR(255) DEFAULT NULL,
    PRIMARY KEY (id),
    KEY FKhro52ohfqfbay9774bev0qinr (user_id),
    CONSTRAINT FKhro52ohfqfbay9774bev0qinr FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS learning_progress (
    id BIGINT NOT NULL AUTO_INCREMENT,
    completed BIT(1) NOT NULL,
    job_id BIGINT DEFAULT NULL,
    skill_name VARCHAR(255) DEFAULT NULL,
    updated_at DATETIME(6) DEFAULT NULL,
    video_id VARCHAR(255) DEFAULT NULL,
    video_title VARCHAR(255) DEFAULT NULL,
    user_id BIGINT NOT NULL,
    PRIMARY KEY (id),
    KEY FKkex4pny6sl5affwroon8lfbjt (user_id),
    CONSTRAINT FKkex4pny6sl5affwroon8lfbjt FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS notifications (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) DEFAULT NULL,
    is_read BIT(1) NOT NULL,
    link_url VARCHAR(255) DEFAULT NULL,
    message VARCHAR(1000) NOT NULL,
    title VARCHAR(255) NOT NULL,
    type VARCHAR(255) DEFAULT NULL,
    user_id BIGINT NOT NULL,
    PRIMARY KEY (id),
    KEY FK9y21adhxn0ayjhfocscqox7bh (user_id),
    CONSTRAINT FK9y21adhxn0ayjhfocscqox7bh FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS job_reports (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) DEFAULT NULL,
    details VARCHAR(1000) DEFAULT NULL,
    reason VARCHAR(255) NOT NULL,
    reporter_email VARCHAR(255) DEFAULT NULL,
    status VARCHAR(255) DEFAULT NULL,
    job_id BIGINT NOT NULL,
    PRIMARY KEY (id),
    KEY FKbfekx1k6mj13mxq8oov4440pn (job_id),
    CONSTRAINT FKbfekx1k6mj13mxq8oov4440pn FOREIGN KEY (job_id) REFERENCES jobs (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS contact_tickets (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) DEFAULT NULL,
    email VARCHAR(255) NOT NULL,
    message VARCHAR(2000) NOT NULL,
    name VARCHAR(255) NOT NULL,
    status VARCHAR(255) DEFAULT NULL,
    subject VARCHAR(255) NOT NULL,
    PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

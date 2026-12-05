-- V5: Employer Internal Notes on Applications + Interview Scheduling & Scorecards

ALTER TABLE applications
    ADD COLUMN employer_notes TEXT DEFAULT NULL;

CREATE TABLE IF NOT EXISTS interviews (
    id BIGINT NOT NULL AUTO_INCREMENT,
    application_id BIGINT NOT NULL,
    employer_id BIGINT NOT NULL,
    candidate_id BIGINT NOT NULL,
    job_id BIGINT NOT NULL,
    interview_date VARCHAR(20) NOT NULL,
    interview_time VARCHAR(20) NOT NULL,
    interview_mode VARCHAR(30) NOT NULL,
    meeting_link VARCHAR(500) DEFAULT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'SCHEDULED',
    technical_rating INT DEFAULT NULL,
    communication_rating INT DEFAULT NULL,
    problem_solving_rating INT DEFAULT NULL,
    overall_rating INT DEFAULT NULL,
    feedback TEXT DEFAULT NULL,
    recommendation VARCHAR(40) DEFAULT NULL,
    created_at DATETIME(6) DEFAULT NULL,
    updated_at DATETIME(6) DEFAULT NULL,
    PRIMARY KEY (id),
    KEY idx_interviews_employer (employer_id),
    KEY idx_interviews_candidate (candidate_id),
    KEY idx_interviews_app (application_id),
    CONSTRAINT fk_interviews_app FOREIGN KEY (application_id) REFERENCES applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_interviews_emp FOREIGN KEY (employer_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_interviews_cand FOREIGN KEY (candidate_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_interviews_job FOREIGN KEY (job_id) REFERENCES jobs (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

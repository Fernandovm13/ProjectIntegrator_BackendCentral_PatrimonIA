CREATE DATABASE IF NOT EXISTS patrimonia_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE patrimonia_db;

-- 1. Roles table
CREATE TABLE IF NOT EXISTS roles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Insert 3 roles: admin/moderador, turista, contribuidor
INSERT INTO roles (name) VALUES ('admin'), ('turista'), ('contribuidor')
ON DUPLICATE KEY UPDATE name=name;

-- 2. Users table
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) NOT NULL UNIQUE,
    email VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role_id INT NOT NULL,
    is_premium BOOLEAN DEFAULT FALSE,
    reputation_score INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 3. Categories table
CREATE TABLE IF NOT EXISTS categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Insert specific categories: Leyendas, Fiestas, Rituales
INSERT INTO categories (name, description) VALUES 
('Leyendas', 'Mitos, leyendas y relatos fantásticos transmitidos oralmente.'),
('Fiestas', 'Celebraciones populares y de la comunidad.'),
('Rituales', 'Ritos tradicionales y ceremonias sagradas o de costumbres.'),
('Historias', 'Crónicas, memorias y relatos históricos comunitarios.'),
('Canciones', 'Cantos, música oral y piezas tradicionales.')
ON DUPLICATE KEY UPDATE name=name;

-- 4. Communities table
CREATE TABLE IF NOT EXISTS communities (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    location VARCHAR(255) NOT NULL,
    UNIQUE KEY unique_community_name (name),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

INSERT INTO communities (name, location) VALUES 
('Suchiapa', 'Región Metropolitana de Chiapas'),
('San Cristóbal de las Casas', 'Altos de Chiapas'),
('Zinacantán', 'Altos de Chiapas'),
('Chamula', 'Altos de Chiapas'),
('Tenejapa', 'Altos de Chiapas'),
('Palenque', 'Selva Lacandona'),
('Ocosingo', 'Selva Lacandona')
ON DUPLICATE KEY UPDATE name=name;

-- 5. Stories (Relatos) table
CREATE TABLE IF NOT EXISTS stories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    category_id INT NOT NULL,
    community_id INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    content_text TEXT NOT NULL,
    audio_url VARCHAR(500) DEFAULT NULL,
    latitude DECIMAL(9,6) DEFAULT NULL,
    longitude DECIMAL(9,6) DEFAULT NULL,
    ai_confidence_score DECIMAL(5,2) DEFAULT 0.00,
    status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_user_story_title (user_id, title),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
    FOREIGN KEY (community_id) REFERENCES communities(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS story_topics (
    story_id INT NOT NULL,
    topic VARCHAR(120) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (story_id, topic),
    FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 6. Validations table
CREATE TABLE IF NOT EXISTS validations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    story_id INT NOT NULL,
    user_id INT NOT NULL,
    vote ENUM('approve', 'reject') NOT NULL,
    comment TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE KEY unique_user_story_validation (user_id, story_id)
) ENGINE=InnoDB;

-- 7. Favorites table
CREATE TABLE IF NOT EXISTS favorites (
    user_id INT NOT NULL,
    story_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, story_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS story_dislikes (
    user_id INT NOT NULL,
    story_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, story_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS story_reads (
    user_id INT NOT NULL,
    story_id INT NOT NULL,
    read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, story_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 8. Events table
CREATE TABLE IF NOT EXISTS events (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    event_date DATETIME NOT NULL,
    location VARCHAR(255) NOT NULL,
    latitude DECIMAL(9,6) DEFAULT NULL,
    longitude DECIMAL(9,6) DEFAULT NULL,
    created_by INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Demo data for mobile integration. Password for all demo users: PatrimonIA123
INSERT INTO users (username, email, password_hash, role_id, is_premium, reputation_score)
SELECT seed.username, seed.email, seed.password_hash, roles.id, seed.is_premium, seed.reputation_score
FROM (
    SELECT 'Admin PatrimonIA' username, 'admin@patrimonia.app' email, '$2a$10$niZpAv9t186hGqDH4aFNPeQRh9npOBMcAtBb7ms4mgCtdoJG5dZpm' password_hash, 'admin' role_name, 1 is_premium, 18 reputation_score
    UNION ALL SELECT 'María López', 'maria@patrimonia.app', '$2a$10$niZpAv9t186hGqDH4aFNPeQRh9npOBMcAtBb7ms4mgCtdoJG5dZpm', 'contribuidor', 0, 7
    UNION ALL SELECT 'Don Mariano Pérez', 'mariano@patrimonia.app', '$2a$10$niZpAv9t186hGqDH4aFNPeQRh9npOBMcAtBb7ms4mgCtdoJG5dZpm', 'contribuidor', 0, 11
    UNION ALL SELECT 'Ana Exploradora', 'ana@patrimonia.app', '$2a$10$niZpAv9t186hGqDH4aFNPeQRh9npOBMcAtBb7ms4mgCtdoJG5dZpm', 'turista', 0, 2
) seed
JOIN roles ON roles.name = seed.role_name
ON DUPLICATE KEY UPDATE
    role_id = VALUES(role_id),
    is_premium = VALUES(is_premium),
    reputation_score = VALUES(reputation_score);

INSERT INTO stories (user_id, category_id, community_id, title, content_text, audio_url, latitude, longitude, ai_confidence_score, status)
SELECT users.id, categories.id, communities.id, seed.title, seed.content_text, seed.audio_url, seed.latitude, seed.longitude, seed.ai_confidence_score, seed.status
FROM (
    SELECT 'maria@patrimonia.app' email, 'Leyendas' category_name, 'Suchiapa' community_name, 'El tambor de Suchiapa' title,
      'En Suchiapa se cuenta que el tambor antiguo no solo marcaba el paso de la danza: también reunía a las familias cuando el río crecía y había que proteger las milpas. Las personas mayores dicen que su sonido todavía se reconoce en las fiestas del pueblo.' content_text,
      NULL audio_url, 16.629100 latitude, -93.105800 longitude, 0.94 ai_confidence_score, 'approved' status
    UNION ALL SELECT 'mariano@patrimonia.app', 'Fiestas', 'Suchiapa', 'La danza del Calalá',
      'Durante la fiesta, las calles se llenan de música, máscaras y pasos aprendidos desde la infancia. Cada familia guarda una forma particular de preparar la ropa, compartir comida y contar por qué la danza sigue viva.',
      NULL, 16.628600, -93.106500, 0.91, 'approved'
    UNION ALL SELECT 'maria@patrimonia.app', 'Rituales', 'Chamula', 'El rezo del maíz nuevo',
      'Antes de probar los primeros elotes, la comunidad agradece a la tierra. El rezo se acompaña de velas, palabras en lengua materna y la memoria de quienes enseñaron a sembrar mirando la lluvia.',
      NULL, 16.784100, -92.689900, 0.88, 'approved'
    UNION ALL SELECT 'mariano@patrimonia.app', 'Leyendas', 'Zinacantán', 'El Sombrerón de Zinacantán',
      'En los caminos cercanos a las flores aparece un hombre pequeño con sombrero amplio. Las abuelas advierten que no se le debe responder si canta de noche, porque su música confunde el regreso a casa.',
      NULL, 16.760700, -92.722600, 0.86, 'approved'
    UNION ALL SELECT 'maria@patrimonia.app', 'Historias', 'San Cristóbal de las Casas', 'El mercado de los sábados',
      'El mercado guarda voces de varias comunidades. Entre textiles, semillas y medicina tradicional, muchas familias recuerdan los viajes que hacían sus abuelos para vender, comprar y saludar a conocidos.',
      NULL, 16.737000, -92.637600, 0.79, 'approved'
    UNION ALL SELECT 'mariano@patrimonia.app', 'Canciones', 'Tenejapa', 'Canto para abrir camino',
      'Este canto se entona en voz baja antes de caminar hacia el monte. No se canta para presumir, sino para pedir respeto por el sendero y recordar que nadie camina solo.',
      NULL, 16.817700, -92.506700, 0.82, 'approved'
    UNION ALL SELECT 'maria@patrimonia.app', 'Rituales', 'Palenque', 'Copal para la primera lluvia',
      'Cuando el cielo cambia de olor, algunas familias encienden copal para recibir la temporada. La práctica conserva palabras de gratitud por el agua, los árboles y los animales del entorno.',
      NULL, 17.509200, -91.982500, 0.73, 'pending'
) seed
JOIN users ON users.email = seed.email
JOIN categories ON categories.name = seed.category_name
JOIN communities ON communities.name = seed.community_name
LEFT JOIN stories existing_story ON existing_story.user_id = users.id AND existing_story.title = seed.title
WHERE existing_story.id IS NULL;

INSERT INTO story_topics (story_id, topic)
SELECT stories.id, seed.topic
FROM (
    SELECT 'El tambor de Suchiapa' title, 'Danza tradicional' topic
    UNION ALL SELECT 'El tambor de Suchiapa', 'Río y milpa'
    UNION ALL SELECT 'La danza del Calalá', 'Fiestas comunitarias'
    UNION ALL SELECT 'La danza del Calalá', 'Máscaras'
    UNION ALL SELECT 'El rezo del maíz nuevo', 'Medicina ancestral'
    UNION ALL SELECT 'El rezo del maíz nuevo', 'Milpa sagrada'
    UNION ALL SELECT 'El Sombrerón de Zinacantán', 'Naguales y apariciones'
    UNION ALL SELECT 'El Sombrerón de Zinacantán', 'Caminos antiguos'
    UNION ALL SELECT 'El mercado de los sábados', 'Textiles'
    UNION ALL SELECT 'El mercado de los sábados', 'Memoria oral'
    UNION ALL SELECT 'Canto para abrir camino', 'Música tradicional'
    UNION ALL SELECT 'Copal para la primera lluvia', 'Ceremonias de lluvia'
) seed
JOIN stories ON stories.title = seed.title
ON DUPLICATE KEY UPDATE topic = VALUES(topic);

INSERT INTO favorites (user_id, story_id)
SELECT users.id, stories.id
FROM (
    SELECT 'ana@patrimonia.app' email, 'El tambor de Suchiapa' title
    UNION ALL SELECT 'ana@patrimonia.app', 'La danza del Calalá'
    UNION ALL SELECT 'maria@patrimonia.app', 'El Sombrerón de Zinacantán'
) seed
JOIN users ON users.email = seed.email
JOIN stories ON stories.title = seed.title
ON DUPLICATE KEY UPDATE created_at = created_at;

INSERT INTO story_reads (user_id, story_id)
SELECT users.id, stories.id
FROM (
    SELECT 'ana@patrimonia.app' email, 'El tambor de Suchiapa' title
    UNION ALL SELECT 'ana@patrimonia.app', 'El Sombrerón de Zinacantán'
    UNION ALL SELECT 'maria@patrimonia.app', 'La danza del Calalá'
) seed
JOIN users ON users.email = seed.email
JOIN stories ON stories.title = seed.title
ON DUPLICATE KEY UPDATE read_at = read_at;

INSERT INTO validations (story_id, user_id, vote, comment)
SELECT stories.id, users.id, seed.vote, seed.comment
FROM (
    SELECT 'El tambor de Suchiapa' title, 'admin@patrimonia.app' email, 'approve' vote, 'Relato apto para el corpus comunitario.' comment
    UNION ALL SELECT 'La danza del Calalá', 'admin@patrimonia.app', 'approve', 'Valida una práctica cultural vigente.'
    UNION ALL SELECT 'El rezo del maíz nuevo', 'admin@patrimonia.app', 'approve', 'Memoria ritual documentada.'
) seed
JOIN stories ON stories.title = seed.title
JOIN users ON users.email = seed.email
ON DUPLICATE KEY UPDATE vote = VALUES(vote), comment = VALUES(comment);

INSERT INTO events (title, description, event_date, location, latitude, longitude, created_by)
SELECT seed.title, seed.description, seed.event_date, seed.location, seed.latitude, seed.longitude, users.id
FROM (
    SELECT 'Encuentro de memorias de Suchiapa' title, 'Sesión comunitaria para escuchar relatos, canciones y recuerdos familiares.' description, '2026-08-15 18:00:00' event_date, 'Casa de Cultura de Suchiapa' location, 16.629100 latitude, -93.105800 longitude, 'admin@patrimonia.app' email
    UNION ALL SELECT 'Taller de archivo oral', 'Taller para registrar testimonios y clasificar memorias por comunidad y categoría.', '2026-09-05 10:00:00', 'San Cristóbal de las Casas', 16.737000, -92.637600, 'admin@patrimonia.app'
) seed
JOIN users ON users.email = seed.email
LEFT JOIN events existing_event ON existing_event.title = seed.title AND existing_event.created_by = users.id
WHERE existing_event.id IS NULL;

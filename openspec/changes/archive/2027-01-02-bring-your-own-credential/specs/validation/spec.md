# validation Specification

## ADDED Requirements

### Requirement: Los problemas se entienden

Lo que suele estar mal en una credencial escrita a mano debe (MUST) explicarse en castellano, con cómo se escribe si tiene una forma concreta, y debe (MUST) decir en qué
parte está: qué es y cómo se llama.

#### Scenario: Una fecha sin la hora

- **GIVEN** una credencial con la fecha `2026-11-20`
- **WHEN** se valida
- **THEN** se dice que tiene que ser una fecha con su hora, con un ejemplo, y en qué parte está

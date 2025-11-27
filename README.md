# Doctoralia Migration Pipeline - Rodrigo Manrique Morante

Pipeline de migración de datos que extrae información de médicos desde [Doctoralia Perú](https://www.doctoralia.pe), genera datos ficticios de pacientes y citas, y carga todo en PostgreSQL.

## Descripción

Este proyecto implementa un pipeline completo de ETL (Extract, Transform, Load) desarrollado en **TypeScript** que:

1. **Extrae** datos reales de médicos desde la web pública de Doctoralia usando **Axios + Cheerio** para HTML estático y **Puppeteer** para contenido dinámico (calendarios)
2. **Transforma** los datos crudos en estructuras tipadas, limpiando nombres, direcciones y parseando servicios desde atributos Vue
3. **Genera** datos ficticios de pacientes y citas usando **Faker.js**, respetando la disponibilidad real de cada médico
4. **Carga** todos los datos en PostgreSQL usando **Prisma ORM** como única interfaz de acceso a la base de datos

### Uso de Prisma

- **Schema**: `prisma/schema.prisma` define el modelo de datos que coincide exactamente con el `schema.sql` proporcionado
- **Migraciones**: Se usa `prisma db push` para sincronizar el schema con la base de datos
- **Cliente**: Todas las operaciones CRUD usan `@prisma/client` (inserts, queries, deletes)
- **Multi-schema**: Configurado con `previewFeatures = ["multiSchema"]` para usar el schema `clinic`

## Cómo Levantar el Proyecto (Requisito instalar Docker)

   Nota: Para esta prueba tecnica se subira el .env. 

## Cómo Levantar el Proyecto (Requisito instalar Docker)

   Nota: Para esta prueba tecnica se subira el .env. 

### Pasos para ejecutar con un solo comando (Recomendado usar: docker-compose up --build)

1. **Abrir Terminal en la carpeta del proyecto**
   
   **Windows:**
   - Abre la carpeta del proyecto en el Explorador de Archivos
   - Haz clic en la barra de direcciones
   - Escribe `cmd` y presiona Enter
   (O abre una ventana de CMD y navega hasta la carpeta del proyecto usando cd ruta/del/proyecto)
   
   **Mac/Linux:**
   - Abre Terminal
   - Navega a la carpeta: `cd /ruta/del/proyecto`

2. **Ejecutar Docker Compose (recomendado usar: docker-compose up --build )** 


```bash
docker-compose up --build
```

o

```bash
docker-compose up 
```


Esto automáticamente:
1. Levanta PostgreSQL con el esquema `clinic`
2. Espera a que la base de datos esté lista (healthcheck)
3. Ejecuta migraciones de Prisma
4. Carga los datos JSON pre-scrapeados en la base de datos

### Verificar los Datos

Después de ejecutar `docker-compose up`, puedes verificar los datos usando:

**pgAdmin** (incluido):
- URL: http://localhost:5050
- Email: `admin@admin.com`
- Password: `admin`
- Al conectar, usa password: `postgres`

**Prisma Studio** (incluido):
- URL: http://localhost:5555

## Tecnologías Utilizadas

- **Runtime**: Node.js 22.x (LTS)
- **Lenguaje**: TypeScript 5.3
- **ORM**: Prisma 5.10
- **Base de datos**: PostgreSQL 16
- **Scraping**: Axios + Cheerio (rápido) + Puppeteer (calendario)
- **Generación de datos**: Faker.js 8
- **Testing**: Jest + ts-jest
- **Containerización**: Docker & Docker Compose


## Estructura del Proyecto

```
.
├── docker/
│   ├── Dockerfile          # Multi-stage build con Puppeteer
│   ├── entrypoint.js       # Espera DB + migraciones + carga
│   └── init.sql            # Crea schema clinic
├── prisma/
│   ├── schema.prisma       # Modelo Prisma = schema.sql
│   └── migrations/         # Migraciones
├── src/
│   ├── domain/             # Entidades e interfaces
│   ├── infrastructure/     # Scrapers, generators, repositories
│   ├── presentation/       # Logger
│   ├── scriptScraping.ts   # Script de scraping
│   └── loadData.ts         # Carga a PostgreSQL
├── tests/                  # Tests Jest
├── data/                   # JSONs generados
├── docker-compose.yml      # Orquestación
├── schema.sql              # Esquema SQL proporcionado
└── package.json            # Dependencias
```

### Arquitectura src mas detallada

```
src/
├── domain/                 # Entidades e interfaces
│   ├── entities/           # Doctor, Patient, Appointment, Treatment
│   └── interfaces/         # IScraperService, IDataGenerator, IRepository
├── infrastructure/
│   ├── database/           # PrismaService, Repositories
│   ├── generators/         # PatientGenerator, AppointmentGenerator
│   └── scrapers/           # AxiosDoctoraliaScraper, CalendarScraper
├── presentation/           # Logger, ProgressTracker
├── scriptScraping.ts       # Script principal de scraping
└── loadData.ts             # Carga datos JSON a PostgreSQL
```

## Script Principal del scraping: scriptScraping.ts

El script `src/scriptScraping.ts` es el **único script necesario** para ejecutar todo el proceso de scraping. Combina todas las funcionalidades en un solo archivo con arquitectura de clases.

## Scripts Disponibles

```bash
# Scraping
npm run scrape          # Ejecuta scriptScraping.ts (scraping mas completo con puppeteer, recomendado)
npm run scrape:fast     # Scraping sin Puppeteer (solo Axios, más rápido)
```

### Fases del Script de Scraping

| Fase | Descripción | Output |
|------|-------------|--------|
| **Fase 1** | Scraping de páginas de búsqueda (`/buscar?q={specialty}&loc={city}&page={n}`). Usa atributo `data-doctor-name` para nombres limpios. Fallback con selector `.dp-doctor-card`. 10 especialidades × 3 ciudades × 2 páginas. Delay: 2s. | Lista de doctores con `id`, `name`, `profileUrl`, `specialty`, `city`, `rating`, `reviewCount` |
| **Fase 2** | Scraping de perfiles individuales. Extrae teléfono de `href="tel:..."` o patrón `9\d{8}`. Dirección de `data-test-id="address-info-street"`. Servicios parseando prop Vue `:services="[...]"`. Delay: 1.5s. | Doctores con `phoneNumber`, `address`, `treatments[]`, `availability[]` |
| **Fase 2.5** | Scraping de calendario con Puppeteer headless. Busca slots en: atributos `data-slot-*`, celdas `.dp-calendar-day`, y JSON `"availableSlots"` en scripts. Delay: 3s. | `availability[]` actualizado con slots reales |
| **Fase 3** | Generación de 100 pacientes ficticios con Faker.js. DNI peruano (8 dígitos), teléfono (+51 9xxxxxxxx), email, fecha nacimiento (1950-2005), género, ciudades peruanas. | `patients[]` con 100 registros |
| **Fase 4** | Generación de 100 citas cruzando pacientes con doctores. Fecha/hora respeta `dayOfWeek` del slot. Estados: scheduled, completed, cancelled, no_show. Duración del `treatment.durationMinutes`. | `appointments[]` con 100 registros |
| **Fase 5** | Guardado en formato JSON con indentación. Resumen final con estadísticas: doctores con teléfono (%), con dirección (%), con servicios reales (%), con servicios online (%). | `data/doctors.json`, `data/patients.json`, `data/appointments.json` |

### Características

- **Nombres limpios**: Usa el atributo `data-doctor-name` del endpoint `/buscar` para obtener nombres con títulos (Dr., Dra., Nut., Ps)
- **Especialidades formateadas**: Con acentos (Cardiólogo, Dermatólogo, Ginecólogo, etc.)
- **Tratamientos por especialidad**: Generados automáticamente según la especialidad del médico
- **Extracción de teléfonos**: Desde enlaces `tel:` y patrones de números peruanos
- **Extracción de direcciones**: Desde atributos `data-test-id="address-info-street"`
- **Rate limiting**: 2s búsquedas, 1.5s perfiles, 3s calendarios
- **Retry automático**: 3 intentos con exponential backoff (2s → 4s → 8s)
- **Manejo de errores 405**: Continúa con datos parciales sin interrumpir

### Datos Obtenidos de Doctoralia

| Campo | Fuente | Método de Extracción |
|-------|--------|---------------------|
| Nombre completo | Búsqueda | Atributo `data-doctor-name` |
| Especialidad | Búsqueda | Parámetro de búsqueda + formateo |
| Ciudad | Búsqueda | Parámetro de búsqueda + formateo |
| Dirección | Perfil | `data-test-id="address-info-street"` |
| Teléfono | Perfil | `href="tel:..."` o regex `9\d{8}` |
| Rating | Perfil | `itemprop="ratingValue"` |
| Opiniones | Perfil | `itemprop="reviewCount"` |
| URL perfil | Búsqueda | Atributo `data-doctor-url` |
| Tratamientos | Perfil | Prop Vue `:services="[...]"` (JSON) |
| Disponibilidad | Perfil/Calendario | Puppeteer + selectores dinámicos |

### Datos Generados (Ficticios)

**Pacientes** (Faker.js):
- Nombre completo (nombres peruanos)
- DNI: 8 dígitos numéricos
- Teléfono: +51 9xxxxxxxx
- Email: formato válido

**Citas**:
- Asociadas a médico existente
- Asociadas a paciente existente
- Asociadas a tratamiento del mismo médico
- Dentro de la disponibilidad real del médico
- Estados: `scheduled`, `completed`, `cancelled`

## Esquema de Base de Datos

El proyecto usa el `schema.sql` proporcionado sin modificaciones.

### Prisma Schema

El archivo `prisma/schema.prisma` coincide exactamente con `schema.sql`:
- Usa `multiSchema` para el schema `clinic`
- Define los ENUMs `appointment_status` y `visit_modality`
- Incluye todos los índices especificados
- Constraint único `ux_treatments_doctor_name`

## Volumen de Datos

| Tabla | Registros Típicos |
|-------|-------------------|
| doctors | ~370 |
| treatments | ~1000 (~3 por médico) |
| doctor_availability | ~1200 (~3 slots por médico) |
| patients | 100 |
| appointments | 100 |

## Servicios Docker

| Servicio | Puerto | Descripción |
|----------|--------|-------------|
| `db` | 5432 | PostgreSQL 16 |
| `app` | - | Pipeline de migración |
| `prisma-studio` | 5555 | GUI para explorar datos |
| `pgadmin` | 5050 | Administrador PostgreSQL |

## Limitaciones y Supuestos

### Limitaciones Técnicas

| Limitación | Descripción | Mitigación |
|------------|-------------|------------|
| **Rate limiting** | Doctoralia bloquea IPs tras muchos requests | Delays de 1.5-3s, retry con backoff exponencial |
| **Datos parciales** | ~45% de doctores tienen teléfono público | Campo nullable, dato opcional |
| **Disponibilidad genérica** | Se obtiene por día de semana, no fechas exactas | Convertido a fechas reales al cargar |
| **Errores 405** | Algunas ciudades/especialidades bloqueadas | Retry 3 veces, continúa con datos parciales |

### Qué Se Intentó

1. **Axios + Cheerio**: Scraping rápido de HTML estático
2. **Puppeteer headless**: Para contenido dinámico (calendario)
3. **Retry con backoff exponencial**: 3 intentos, delays 2s → 4s → 8s
4. **Parsing de JSON Vue**: Extracción de servicios desde `:services="[...]"`
5. **User-Agent Chrome**: Simula navegador real

### Hasta Dónde Se Llegó

| Métrica | Resultado |
|---------|-----------|
| Doctores scrapeados | ~370 |
| Con teléfono | ~45% |
| Con dirección | ~99% |
| Tratamientos | ~1000 (~3 por doctor) |
| Errores 405 | ~20% requests en ciudades secundarias |

### Qué Se Haría en entorno controlado

| Mejora | Descripción |
|--------|-------------|
| Proxy rotativo | Pool de IPs para evitar bloqueos |
| Caché Redis | Evitar re-scraping |
| Cola de tareas | Bull/BullMQ para distribución |
| Scraping nocturno | Horarios de bajo tráfico |

### Supuestos del Diseño

1. **Scraping pre-ejecutado**: Los JSONs se generan antes del deploy. `docker-compose up` solo carga datos existentes.

2. **Pacientes ficticios**: 100 pacientes con datos peruanos realistas (DNI 8 dígitos, teléfonos +51).

3. **Citas coherentes**: Cada cita usa un tratamiento del doctor correspondiente y respeta su disponibilidad.

4. **Ciudades limitadas**: Lima, Arequipa, Cusco (configurable).

5. **Sin autenticación**: Solo endpoints públicos de Doctoralia.


## Características Extras Implementadas

### 1. Logs Claros del Progreso

El script implementa un sistema de logging con barras de progreso visuales:

```
[06:07:23] ════════════════════════════════════════════════════════════
[06:07:23] 📋 Phase 1: Scraping search pages
[06:07:23] ════════════════════════════════════════════════════════════
[06:07:23] Fetching: cardiologo in lima (page 1)
[06:07:24]   ✓ Found 10 new doctors
[06:07:26]   📊 Total for cardiologo/lima: 23

[06:09:52] 👤 Phase 2: Scraping individual profiles...
[06:09:52] [████████████░░░░░░░░] 60% (206/344) Dr. Juan Pérez

╔════════════════════════════════════════════════════════════╗
║                    SCRAPING COMPLETE                       ║
╠════════════════════════════════════════════════════════════╣
║  Doctors:                 344                              ║
║  With phone:              155 (45%)                        ║
║  With address:            341 (99%)                        ║
║  Total time:            12m 34s                            ║
╚════════════════════════════════════════════════════════════╝
```

Características del sistema de logging:
- **Timestamps** en cada línea para tracking temporal
- **Barras de progreso** visuales con porcentaje
- **Resumen final** con estadísticas completas
- **Indicadores de fase** claros (Phase 1, 2, 3...)

### 2. Tests Automatizados

El proyecto incluye tests unitarios con Jest organizados en la carpeta `tests/`:

```bash
# Ejecutar tests
npm test
```

#### Archivos de Test

```
tests/
├── PatientGenerator.test.ts      # Tests de generación de pacientes
├── AppointmentGenerator.test.ts  # Tests de generación de citas
├── scriptScraping.test.ts        # Tests de funciones del scraper
└── loadData.test.ts              # Tests de carga de datos a BD
```

#### PatientGenerator.test.ts

| Suite | Test | Descripción |
|-------|------|-------------|
| generate | should generate the specified number | Verifica cantidad de pacientes generados |
| | should generate patients with valid data | Valida DNI (8 dígitos), teléfono peruano, email |
| | should call progress callback | Verifica callback de progreso |
| | should handle zero patients | Maneja caso edge de 0 pacientes |
| toJSON | should convert patients to JSON format | Verifica conversión a JSON con timestamps |

#### AppointmentGenerator.test.ts

| Suite | Test | Descripción |
|-------|------|-------------|
| generate | should generate appointments | Verifica generación de citas |
| | should respect status distribution | Valida distribución 70/20/10 de estados |
| validateNoOverlap | should detect overlapping appointments | Detecta solapamiento de citas |
| | should allow non-overlapping appointments | Permite citas sin solapamiento |
| validateWithinAvailability | should validate within availability | Citas dentro de disponibilidad |
| | should reject outside availability | Rechaza citas fuera de horario |

#### scriptScraping.test.ts

| Suite | Test | Descripción |
|-------|------|-------------|
| Patient Generation | should generate correct count | Verifica cantidad de pacientes |
| | patients should have all fields | Valida campos requeridos (DNI, email, etc.) |
| | patient cities should be valid | Ciudades peruanas válidas |
| Appointment Generation | should generate correct count | Verifica cantidad de citas |
| | appointments should have all fields | Valida campos requeridos |
| | endDateTime after startDateTime | Fechas consistentes |
| | times within business hours | Horarios válidos (8-20h) |
| Mock Doctor Data | doctors should have valid structure | Estructura correcta |
| | treatments should have valid prices | Precios en PEN |
| | availability should have valid dayOfWeek | Días 1-7 válidos |
| Utility Functions | formatSpecialty | Formatea especialidades con acentos |
| | cleanName | Limpia nombres de doctores |
| | cleanAddress | Limpia direcciones |
| Data Loading Functions | generateDocumentNumber | Genera DNI de 8 dígitos |
| | Appointment Status Mapping | Mapea estados a BD |

#### loadData.test.ts

| Suite | Test | Descripción |
|-------|------|-------------|
| cleanAddress | handles empty/null | Retorna null para direcciones vacías |
| | cleans whitespace | Normaliza espacios y tabs |
| | cuts at keywords | Corta en "Mapa" y "Dirección 2" |
| | truncates long addresses | Trunca a 150 caracteres |
| generateDocumentNumber | generates 8-digit DNI | Formato DNI peruano válido |
| | generates unique values | Alta unicidad (>95%) |
| createAvailabilityDateTime | creates correct time | Hora y minutos correctos |
| | creates future dates | Fechas en el futuro |
| Status Mapping | maps all statuses | completed, cancelled, no_show, scheduled |
| Rating Normalization | normalizes ratings > 5 | Normaliza ratings como porcentajes |
| Appointment Duration | calculates 30 min duration | Calcula fin = inicio + 30min |
| | handles hour/day rollover | Maneja cambio de hora/día |


### 3. Manejo de Reintentos ante Errores de Red

El scraper implementa **retry logic con backoff exponencial** para manejar errores de red:

```typescript
// Configuración de reintentos
const CONFIG = {
  MAX_RETRIES: 3,           // Máximo 3 intentos
  RETRY_DELAY_MS: 2000,     // Delay base de 2 segundos
  // Backoff exponencial: 2s → 4s → 8s
};
```
**Comportamiento:**
- **Primer intento falla**: Espera 2 segundos, reintenta
- **Segundo intento falla**: Espera 4 segundos, reintenta
- **Tercer intento falla**: Registra error, continúa con siguiente item

**Errores manejados:**
- Timeouts de conexión
- Errores HTTP 4xx/5xx
- Rate limiting (405, 429)
- Errores de red temporales


## Stack Técnico

| Tecnología | Versión | Uso |
|------------|---------|-----|
| Node.js | 20.x LTS | Runtime |
| TypeScript | 5.3 | Lenguaje |
| Prisma | 5.10 | ORM |
| PostgreSQL | 16 | Base de datos |
| Axios | 1.6 | HTTP client |
| Cheerio | 1.0 | HTML parser |
| Puppeteer | 22 | Browser automation |
| Faker.js | 8.4 | Datos ficticios |
| Jest | 29 | Testing |
| Docker | - | Containerización |

## Extras Implementados

- [x] Logs claros del progreso (barras de progreso, timestamps, fases)
- [x] Tests automatizados (Jest)
- [x] Manejo de reintentos ante errores de red (backoff exponencial)
- [x] Scripts npm configurados
- [x] Clean Architecture (domain, infrastructure, presentation)
- [x] Prisma Studio y pgAdmin incluidos en docker-compose

## Solución de Problemas
   - Si el puerto 5432 está ocupado: `docker-compose down && docker-compose up`

## Autor

Rodrigo Manrique Morante

## Licencia

MIT
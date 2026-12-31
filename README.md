# El mejor patio

Juego de subastas para dos, cada uno en su móvil. Los dos empiezan con el mismo dinero, pujan por cada cosa y decoran su patio en 3D.

- `index.html` y `estilo.css`: la página.
- `js/modelos.js`: catálogo (nombre, precio y sitio de cada objeto) y modelos 3D.
- `js/escena.js`: cámara, luces y arrastre de objetos (Three.js).
- `js/juego.js`: pantallas y conexión con Supabase.
- `supabase/schema.sql`: tablas y reglas de la subasta. Ya aplicado en el proyecto `juego-ranking`.

No hay que compilar nada: Vercel publica la carpeta tal cual en cada cambio de `main`.

Para añadir un objeto: su ficha en `CATALOGO`, su modelo en `HACER` y su nombre en la función `patio_sortear` de la base de datos.

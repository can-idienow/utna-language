# LinguaGrade · UTNA

## Archivos
- `index.html` estructura · `styles.css` diseño · `app.js` interfaz
- `supabase.js` login y datos · `config.js` tus claves · `schema.sql` + `usuarios.sql` base de datos (en ese orden)

## Puesta en marcha
1. Crea un proyecto en Supabase y ejecuta `schema.sql` en el SQL Editor.
2. En Authentication → Providers → Email, desactiva "Allow new users to sign up".
3. Crea usuarios en Authentication → Users y después ejecuta `usuarios.sql`: crea la tabla de usuarios con rol y los registra automáticamente como «Empleado».
4. Pega la URL y la clave pública en `config.js` (nunca la `service_role`).
5. Sirve la carpeta con un servidor local (los módulos ES no funcionan abriendo el archivo directo):
   `python3 -m http.server 8000` y abre http://localhost:8000

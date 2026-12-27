-- Los textos legales que estaban escritos en el código. A partir de aquí se editan desde Admin > Ajustes
INSERT INTO "site_setting" ("key", "value") VALUES
	('texto:legal', '{"intro":"RVWD es un proyecto personal sin ánimo de lucro y sin actividad comercial. No incluye publicidad, ventas ni ningún tipo de ingreso."}'),
	('texto:privacy', '{"intro":"Guardamos solo los datos necesarios para que tu cuenta funcione y para moderar la comunidad. No los vendemos. Puedes pedirnos que los borremos cuando quieras. Usamos pocas cookies y solo tú decides cuáles aceptar."}'),
	('texto:rules', '{"intro":"En RVWD queremos que cualquiera pueda compartir, comentar y conocer gente sin sentirse incómodo. Estas normas explican qué esperamos de ti y qué puedes esperar de nosotros. Son pocas y sencillas: si las sigues, no tendrás ningún problema."}')
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "legal_section" ("id", "document", "position", "group", "title", "body") VALUES
	('legal-0', 'legal', 0, 'general', 'Titular del sitio web', 'Titular: Raquel
Email de contacto: rvwdnotif@gmail.com'),
	('legal-1', 'legal', 1, 'general', 'Objetivo y aceptación', 'RVWD es una red social en la que puedes crear un perfil, publicar contenido e interactuar con otras personas. Al acceder al sitio, crear una cuenta o usarlo, aceptas este documento, las [Normas de la comunidad](/rules) y la [Política de privacidad y cookies](/privacy).'),
	('legal-2', 'legal', 2, 'general', 'Tu cuenta', '- Debes tener al menos 14 años.
- La información que nos des debe ser veraz y estar actualizada.
- Eres responsable de tu contraseña y de lo que ocurra desde tu cuenta. Si crees que alguien accede sin permiso, avísanos cuanto antes.
- Solo puedes tener una cuenta.'),
	('legal-3', 'legal', 3, 'general', 'Tu contenido', 'Lo que publicas es tuyo. Al publicarlo, nos das permiso para mostrarlo en la plataforma, de forma no exclusiva y mientras permanezca publicado. Eres responsable de tener derecho a compartirlo y de que no vulnere derechos de terceros.'),
	('legal-4', 'legal', 4, 'general', 'Lo que no puedes hacer', 'No puedes incumplir las normas de la comunidad, acceder a cuentas ajenas, suplantar a otras personas, usar bots o sistemas automáticos sin permiso, intentar vulnerar la seguridad del sitio ni interferir en su funcionamiento.'),
	('legal-5', 'legal', 5, 'general', 'Moderación y sanciones', 'Podemos ocultar o eliminar contenido y aplicar avisos, suspensiones o baneos según el sistema de tres sanciones descrito en las normas de la comunidad. Si ves contenido ilegal o que incumple las normas, ve a la página de [Normas de la comunidad](/rules) y consulta cómo continuar.'),
	('legal-6', 'legal', 6, 'general', 'Propiedad intelectual', 'Los diseños, textos, logotipos, código y demás elementos del sitio son de RVWD o se usan con licencia, y no pueden reproducirse ni distribuirse sin permiso. El contenido de los usuarios sigue siendo de quien lo publica, según el apartado de Tu contenido.'),
	('legal-7', 'legal', 7, 'general', 'Disponibilidad y responsabilidad', 'Nos esforzamos para que la información sea correcta y el servicio funcione, pero puede haber interrupciones por mantenimiento, errores o causas ajenas. RVWD no se hace responsable del contenido publicado por los usuarios, aunque actuará cuando se le informe de un incumplimiento. Esto no limita los derechos que la ley te reconoce como consumidor.'),
	('legal-8', 'legal', 8, 'general', 'Enlaces a terceros', 'Si el sitio enlaza a otras webs, no controlamos su contenido ni somos responsables de él.'),
	('legal-9', 'legal', 9, 'general', 'Eliminar tu cuenta', 'Puedes eliminarla cuando quieras desde [Ajustes de tu perfil](/settings). Tienes 30 días para recuperarla iniciando sesión; después se borra de forma permanente. Nosotros podemos suspenderla o cerrarla si se incumple este documento o las normas de la comunidad.'),
	('legal-10', 'legal', 10, 'general', 'Cambios', 'Podemos actualizar este documento. Si el cambio es importante, te avisaremos antes de que se aplique. Seguir usando el sitio después implica aceptarlo.'),
	('legal-11', 'legal', 11, 'general', 'Ley aplicable', 'Este documento se rige por la legislación española.'),
	('privacy-0', 'privacy', 0, 'privacidad', 'Responsable de tus datos', 'Raquel · rvwdnotif@gmail.com'),
	('privacy-1', 'privacy', 1, 'privacidad', 'Qué datos recogemos', '- **Al registrarte:** nombre de usuario, correo electrónico y contraseña (guardada de forma cifrada).
- **Al usar la red social:** tu perfil, publicaciones, comentarios e interacciones.
- **Al escribirnos:** lo que indiques en los formularios de contacto y sugerencias (nombre, correo y mensaje).
- **Datos técnicos:** dirección IP, tipo de dispositivo y navegador, para la seguridad y el funcionamiento.'),
	('privacy-2', 'privacy', 2, 'privacidad', 'Para qué los usamos y con qué base legal', '| Finalidad | Base legal |
| Crear y gestionar tu cuenta | Ejecución del servicio que solicitas |
| Responder a mensajes y sugerencias | Tu consentimiento |
| Moderar contenido y aplicar las normas | Mantener una comunidad segura |
| Seguridad y prevención de fraude | Interés legítimo |
| Estadísticas de uso y preferencias | Tu consentimiento (cookies) |'),
	('privacy-3', 'privacy', 3, 'privacidad', 'Cuánto tiempo guardamos tus datos', 'Mientras tengas cuenta. Si decides eliminarla, la cerramos y guardamos tus datos 30 días por si quieres recuperarla. Después los borramos, salvo los que debamos conservar por obligación legal. Tus RVWs y comentarios se quedan sin tu nombre, como «usuario eliminado», a menos que pidas borrarlos también. Lo que eliminas deja de verse al momento y lo borramos del todo a los 90 días, o cuando se resuelva la denuncia si tiene una abierta. Las denuncias y sanciones se conservan sin tu usuario; la copia del texto denunciado se borra 90 días después de resolverla. Los mensajes de contacto y las sugerencias se conservan 12 meses.'),
	('privacy-4', 'privacy', 4, 'privacidad', 'Con quién compartimos tus datos', 'No vendemos tus datos a nadie. Solo los compartimos con proveedores necesarios para el servicio, que actúan bajo contrato, o con autoridades cuando la ley lo exija.'),
	('privacy-5', 'privacy', 5, 'privacidad', 'Tus derechos', 'Puedes pedir acceso, rectificación, supresión, oposición, limitación y portabilidad escribiendo a rvwdnotif@gmail.com. Si crees que no hemos tratado bien tus datos, puedes reclamar ante la Agencia Española de Protección de Datos ([aepd.es](https://www.aepd.es)).'),
	('privacy-6', 'privacy', 6, 'privacidad', 'Menores', 'Para usar RVWD debes tener al menos 14 años. Si descubrimos una cuenta de una persona menor de esa edad, la cerraremos.'),
	('privacy-7', 'privacy', 7, 'cookies', 'Qué son', 'Son pequeños archivos que se guardan en tu dispositivo para que la web funcione, recuerde tus preferencias o mida cómo se usa.'),
	('privacy-8', 'privacy', 8, 'cookies', 'Qué cookies usamos', '| Tipo | Para qué | Duración | ¿Pide consentimiento? |
| Necesarias | Iniciar sesión y mantener la seguridad | Sesión | No |
| Preferencias | Recordar idioma o tema | 1 año | Sí |
| Analíticas | Entender cómo se usa la web | 1 año | Sí |
No usamos cookies de publicidad.'),
	('privacy-9', 'privacy', 9, 'cookies', 'Cómo gestionarlas', 'Al entrar por primera vez puedes aceptarlas, rechazarlas o configurarlas. Puedes cambiar tu decisión cuando quieras o borrarlas desde los ajustes de tu navegador. No usamos cookies de terceros.'),
	('privacy-10', 'privacy', 10, 'cookies', 'Cambios', 'Si cambiamos esta política de forma importante, por ejemplo al añadir nuevas cookies o proveedores, te lo diremos y volveremos a pedir tu consentimiento cuando sea necesario.'),
	('rules-0', 'rules', 0, 'normas', 'Trata a los demás con respeto', 'Puedes no estar de acuerdo con alguien, pero sin insultar, humillar ni acosar. Una buena conversación discute ideas, no personas.'),
	('rules-1', 'rules', 1, 'normas', 'Sin odio ni discriminación', 'No permitimos contenido que ataque a personas por su origen, color de piel, religión, género, orientación sexual, discapacidad o cualquier otra característica.'),
	('rules-2', 'rules', 2, 'normas', 'Nada de violencia ni contenido ilegal', 'No publiques amenazas, contenido que incite a la violencia ni nada que infrinja la ley.'),
	('rules-3', 'rules', 3, 'normas', 'Contenido adecuado para todos', 'Aquí hay personas de distintas edades y sensibilidades. No se permite contenido sexual explícito.'),
	('rules-4', 'rules', 4, 'normas', 'Sin spam ni publicidad no autorizada', 'No usamos esta comunidad como un tablón de anuncios. Evita los mensajes repetidos, los enlaces masivos y las cuentas creadas solo para promocionar algo o estafar.'),
	('rules-5', 'rules', 5, 'normas', 'Protege tu privacidad y la de los demás', 'No publiques datos personales de otras personas.'),
	('rules-6', 'rules', 6, 'normas', 'Sé quien eres', 'Usa un perfil real y no te hagas pasar por otra persona, marca o entidad.'),
	('rules-7', 'rules', 7, 'normas', 'Publica solo lo que sea tuyo', 'Comparte contenido propio o que tengas permiso para usar, y cita siempre al autor cuando corresponda.'),
	('rules-8', 'rules', 8, 'mas', 'Casos graves', 'Algunas conductas, como las amenazas, la estafa o cualquier contenido que ponga en riesgo a menores, son tan serias que podemos suspender o eliminar la cuenta sin pasar por los tres pasos.'),
	('rules-9', 'rules', 9, 'mas', 'Cómo denunciar', 'Si ves algo que incumple estas normas, pulsa Denunciar en la publicación, el comentario o el perfil. Elige el motivo y, si quieres, cuéntanos más. Nuestro equipo lo revisará con la mayor brevedad posible. La persona denunciada no sabrá quién ha presentado la denuncia.'),
	('rules-10', 'rules', 10, 'mas', 'Cómo reclamar una sanción', 'Si crees que nos hemos equivocado, puedes pedirnos que lo revisemos desde la [página de contacto](/contact), eligiendo el asunto Problema con mi cuenta e indicando tu usuario y por qué no estás de acuerdo. Se volverá a revisar el caso y se te informará de la decisión final.')
ON CONFLICT DO NOTHING;

'use strict';
(() => {
const copy={
  "en": {
    "title": "Privacy policy",
    "lang": "Language",
    "theme": "Switch theme",
    "back": "Back to Portfolio",
    "draft": "Draft for review — deployment and retention details must be confirmed before public launch.",
    "sections": [
      [
        "Who operates Portfolio?",
        "Operator: [OPERATOR NAME]. Privacy contact: [PRIVACY CONTACT EMAIL]. Hosting: [HOSTING PROVIDER]. Server region: [SERVER REGION]. Email provider: [EMAIL SERVICE PROVIDER]. Other configured providers: [OTHER CONFIGURED PROVIDERS]."
      ],
      [
        "Information you provide",
        "Portfolio stores your account and profile details (including verified login email or Google identity when used), plans, tasks, goals, learning sessions, notes, finance records and optional wellbeing details. It uses these records to provide your personal workspace and calculations. You choose what to enter."
      ],
      [
        "Authentication and technical information",
        "Local passwords are stored as salted hashes. Email verification and password recovery use short-lived codes when mail is configured. Google sign-in exchanges authorization information with Google to verify identity. PostgreSQL stores only session token hashes, member IDs and creation, last use and expiry timestamps. Sessions expire after eight hours and can survive app restarts. Restoring a backup clears sessions. Server memory holds rate limits, including client IP and login identifiers. The database records limited activity events such as login, profile updates, exports and connections."
      ],
      [
        "Access and family sharing",
        "Your records are private by default. You can grant another ordinary account read-only access to selected sections and revoke access. The application administrator sees aggregate counts and database health, not your personal records through admin screens. The infrastructure or database operator can access ordinary stored records. Ordinary records are not end-to-end encrypted."
      ],
      [
        "Optional providers and vault",
        "If you configure a supported external integration, the app sends appropriate requests to that provider to retrieve data. Connection credentials are encrypted server-side. The experimental vault is disabled in production; when enabled, it stores a browser-encrypted envelope. Do not store real secrets in the experimental vault. External providers have their own practices."
      ],
      [
        "Export and deletion",
        "Use Workspace → Profile to download your own non-secret records and request permanent deletion after verifying your identity and typing DELETE. The active database removes your account, owned records and related sharing grants together, and all your sessions become invalid. Other members' own records remain. The deletion audit event contains no account identifier. Exported copies and provider accounts or keys are not deleted by Portfolio; manage those separately."
      ],
      [
        "Backups and retention",
        "Older encrypted backups may retain deleted records. Backup retention: [BACKUP RETENTION PERIOD]. Deletion protection requires an independently stored journal of random account identifiers and deletion times. The supported restore procedure is designed to exclude deleted accounts, and managed backup expiry targets 30 days when configured. Expiry pauses when a backup destination has no completed backup from the last two days, so older records may persist during outages. Actual deployment and off-site retention must be verified; older backups can still contain deleted accounts. Do not interpret deletion as immediate erasure from backup media. Public launch requires a verified expiry and restoration process."
      ],
      [
        "Contact and changes",
        "Contact [PRIVACY CONTACT EMAIL] for privacy questions or corrections. This draft describes the implemented app behavior; the operator must confirm deployment details and retention before publication."
      ]
    ]
  },
  "hi": {
    "title": "गोपनीयता नीति",
    "lang": "भाषा",
    "theme": "थीम बदलें",
    "back": "Portfolio पर वापस जाएँ",
    "draft": "समीक्षा का मसौदा — सार्वजनिक लॉन्च से पहले तैनाती और डेटा रखने की अवधि की पुष्टि आवश्यक है।",
    "sections": [
      [
        "Portfolio का संचालन कौन करता है?",
        "संचालक: [OPERATOR NAME]। गोपनीयता संपर्क: [PRIVACY CONTACT EMAIL]। होस्टिंग: [HOSTING PROVIDER]। सर्वर क्षेत्र: [SERVER REGION]। ईमेल प्रदाता: [EMAIL SERVICE PROVIDER]। अन्य कॉन्फ़िगर किए गए प्रदाता: [OTHER CONFIGURED PROVIDERS]।"
      ],
      [
        "आपकी दी हुई जानकारी",
        "Portfolio आपके खाते और प्रोफ़ाइल का विवरण (उपयोग होने पर सत्यापित लॉगिन ईमेल या Google पहचान सहित), योजनाएँ, काम, लक्ष्य, अध्ययन सत्र, नोट्स, वित्तीय रिकॉर्ड और वैकल्पिक स्वास्थ्य व दिनचर्या की जानकारी रखता है। इनसे निजी कार्यक्षेत्र और गणनाएँ उपलब्ध होती हैं। आप तय करते हैं कि क्या दर्ज करना है।"
      ],
      [
        "प्रमाणीकरण और तकनीकी जानकारी",
        "स्थानीय पासवर्ड नमक (salt) के साथ हैश के रूप में रखे जाते हैं। ईमेल सेट होने पर सत्यापन और पासवर्ड रिकवरी में थोड़े समय के लिए मान्य कोड उपयोग होते हैं। Google साइन-इन पहचान की पुष्टि के लिए Google से प्राधिकरण जानकारी का आदान-प्रदान करता है। PostgreSQL में केवल सत्र टोकन के हैश, सदस्य की ID और बनने, अंतिम उपयोग तथा समाप्ति के समय रखे जाते हैं। सत्र आठ घंटे बाद समाप्त होते हैं और ऐप रीस्टार्ट के बाद भी मान्य रह सकते हैं। बैकअप बहाल करने पर सत्र हटा दिए जाते हैं। सर्वर मेमोरी में प्रयास सीमाएँ रहती हैं, जिनमें क्लाइंट IP और लॉगिन पहचान शामिल हैं। लॉगिन, प्रोफ़ाइल अपडेट, निर्यात और कनेक्शन जैसी सीमित गतिविधियाँ डेटाबेस में दर्ज होती हैं।"
      ],
      [
        "पहुँच और परिवार के साथ साझा करना",
        "आपके रिकॉर्ड डिफ़ॉल्ट रूप से निजी हैं। आप किसी दूसरे सामान्य खाते को चुनिंदा भाग केवल पढ़ने की अनुमति दे सकते हैं और उसे रद्द कर सकते हैं। ऐप का व्यवस्थापक केवल कुल आँकड़े और डेटाबेस की स्थिति देखता है; व्यवस्थापक स्क्रीन पर आपके निजी रिकॉर्ड नहीं। सर्वर या डेटाबेस संचालक सामान्य रिकॉर्ड देख सकता है। सामान्य रिकॉर्ड एंड-टू-एंड एन्क्रिप्टेड नहीं हैं।"
      ],
      [
        "वैकल्पिक प्रदाता और वॉल्ट",
        "यदि आप किसी समर्थित बाहरी सेवा को जोड़ते हैं, तो ऐप उससे डेटा लेने के लिए उचित अनुरोध भेजता है। कनेक्शन के क्रेडेंशियल सर्वर पर एन्क्रिप्टेड हैं। प्रयोगात्मक वॉल्ट प्रोडक्शन में बंद है; सक्षम होने पर ब्राउज़र में एन्क्रिप्ट किया गया डेटा रखता है। इसमें वास्तविक गोपनीय जानकारी न रखें। बाहरी प्रदाताओं की अपनी नीतियाँ हैं।"
      ],
      [
        "निर्यात और खाता हटाना",
        "Workspace → Profile से अपने गैर-गोपनीय रिकॉर्ड डाउनलोड करें और पहचान की पुष्टि तथा DELETE लिखकर स्थायी रूप से खाता हटाने का अनुरोध करें। सक्रिय डेटाबेस आपका खाता, निजी रिकॉर्ड और संबंधित साझाकरण अनुमतियाँ एक साथ हटाता है। सभी सत्र अमान्य हो जाते हैं। दूसरे सदस्यों के अपने रिकॉर्ड सुरक्षित रहते हैं। हटाने की ऑडिट घटना में खाते की पहचान नहीं होती। निर्यात की प्रतियाँ और बाहरी खाते या कुंजियाँ Portfolio नहीं हटाता; उन्हें अलग से संभालें।"
      ],
      [
        "बैकअप और डेटा रखने की अवधि",
        "पुराने एन्क्रिप्टेड बैकअप में हटाए गए रिकॉर्ड रह सकते हैं। बैकअप अवधि: [BACKUP RETENTION PERIOD]। खाता हटाने की सुरक्षा के लिए अलग सर्वर पर यादृच्छिक खाता पहचान और हटाने के समय का जर्नल आवश्यक है। समर्थित पुनर्स्थापना प्रक्रिया हटाए गए खातों को वापस आने से रोकने और कॉन्फ़िगर किए गए बैकअप के लिए 30 दिनों की अवधि का लक्ष्य रखती है। यदि किसी बैकअप स्थान पर पिछले दो दिनों में पूरा बैकअप नहीं है, तो पुराने बैकअप हटाना रुक जाता है; खराबी के दौरान पुराने रिकॉर्ड अधिक समय तक रह सकते हैं। वास्तविक तैनाती और बाहरी बैकअप की अवधि की पुष्टि आवश्यक है। पुराने बैकअप में हटाए गए खाते हो सकते हैं। हटाने का मतलब बैकअप से तत्काल मिटाना नहीं है। सार्वजनिक लॉन्च से पहले समाप्ति और पुनर्स्थापना प्रक्रिया की जाँच आवश्यक है।"
      ],
      [
        "संपर्क और बदलाव",
        "गोपनीयता प्रश्नों या सुधारों के लिए [PRIVACY CONTACT EMAIL] पर संपर्क करें। यह मसौदा ऐप के लागू व्यवहार का वर्णन करता है। प्रकाशन से पहले संचालक को तैनाती और अवधि की पुष्टि करनी होगी।"
      ]
    ]
  },
  "es": {
    "title": "Política de privacidad",
    "lang": "Idioma",
    "theme": "Cambiar tema",
    "back": "Volver a Portfolio",
    "draft": "Borrador para revisión: confirma los detalles del alojamiento y la retención antes del lanzamiento público.",
    "sections": [
      [
        "¿Quién opera Portfolio?",
        "Operador: [OPERATOR NAME]. Contacto de privacidad: [PRIVACY CONTACT EMAIL]. Alojamiento: [HOSTING PROVIDER]. Región del servidor: [SERVER REGION]. Proveedor de correo: [EMAIL SERVICE PROVIDER]. Otros proveedores configurados: [OTHER CONFIGURED PROVIDERS]."
      ],
      [
        "Información que proporcionas",
        "Portfolio guarda tus datos de cuenta y perfil (incluido el correo de acceso verificado o la identidad de Google cuando se utilizan), planes, tareas, metas, sesiones de estudio, notas, registros financieros y datos opcionales de bienestar. Los usa para proporcionar tu espacio personal y realizar cálculos. Tú eliges qué introducir."
      ],
      [
        "Autenticación e información técnica",
        "Las contraseñas locales se guardan como hashes con sal. La verificación y recuperación por correo usan códigos de corta duración cuando el correo está configurado. El acceso con Google intercambia información de autorización con Google para verificar la identidad. PostgreSQL conserva solo los hashes de los tokens de sesión, los ID de miembro y las fechas de creación, último uso y caducidad. Las sesiones caducan a las ocho horas y pueden sobrevivir a los reinicios de la aplicación. La restauración de una copia elimina las sesiones. La memoria del servidor conserva los límites de intentos, con IP del cliente e identificadores de acceso. La base de datos registra actividad limitada, como acceso, cambios de perfil, exportaciones y conexiones."
      ],
      [
        "Acceso y uso compartido familiar",
        "Tus registros son privados por defecto. Puedes conceder y revocar acceso de solo lectura a secciones seleccionadas para otra cuenta normal. El administrador de la aplicación ve totales y el estado de la base de datos, no tus registros personales en las pantallas de administración. El operador de infraestructura o base de datos puede acceder a los registros ordinarios. Estos no tienen cifrado de extremo a extremo."
      ],
      [
        "Proveedores opcionales y bóveda",
        "Si configuras una integración externa compatible, la aplicación envía solicitudes apropiadas al proveedor para recuperar datos. Las credenciales de conexión se cifran en el servidor. La bóveda experimental está desactivada en producción; si se activa, almacena un sobre cifrado en el navegador. No guardes secretos reales en la bóveda experimental. Los proveedores externos tienen sus propias prácticas."
      ],
      [
        "Exportación y eliminación",
        "En Workspace → Profile puedes descargar tus registros propios no secretos y solicitar la eliminación permanente tras verificar tu identidad y escribir DELETE. La base activa elimina conjuntamente tu cuenta, registros propios y permisos de acceso relacionados; todas tus sesiones dejan de funcionar. Los registros propios de otros miembros se conservan. El evento de auditoría de eliminación no contiene identificadores de cuenta. Portfolio no elimina las copias exportadas ni las cuentas o claves de proveedores externos; gestiónalas por separado."
      ],
      [
        "Copias de seguridad y retención",
        "Las copias cifradas anteriores pueden conservar registros eliminados. Retención: [BACKUP RETENTION PERIOD]. La protección requiere un registro externo de identificadores aleatorios de cuenta y fechas de eliminación. El proceso de restauración está diseñado para excluir cuentas eliminadas y aplicar un objetivo de caducidad de 30 días a las copias gestionadas cuando se configura. Si un destino no tiene una copia completa de los últimos dos días, se pausa la caducidad y los registros antiguos pueden conservarse durante una interrupción. Deben verificarse el despliegue real y la retención externa. Las copias antiguas pueden contener cuentas eliminadas. Eliminar una cuenta no borra inmediatamente las copias. El lanzamiento público requiere verificar el proceso de caducidad y restauración."
      ],
      [
        "Contacto y cambios",
        "Contacta con [PRIVACY CONTACT EMAIL] para preguntas de privacidad o correcciones. Este borrador describe el comportamiento implementado; el operador debe confirmar los detalles de despliegue y retención antes de publicarlo."
      ]
    ]
  }
};
const params=new URLSearchParams(location.search);
const $=id=>document.getElementById(id);
const lang=$('privacyLang');
lang.value=Object.hasOwn(copy,params.get('lang'))?params.get('lang'):'en';
const draw=()=>{
  const data=copy[lang.value];
  document.documentElement.lang=lang.value;
  document.title=data.title+' | Portfolio';
  $('privacyTitle').textContent=data.title;
  $('privacyDraft').textContent=data.draft;
  $('privacyLangLabel').textContent=data.lang;
  $('privacyBack').textContent=data.back;
  $('privacyTheme').textContent=data.theme;
  $('privacySections').replaceChildren(...data.sections.map(([heading,body])=>{
    const section=document.createElement('section');section.className='card';
    const h=document.createElement('h2');h.textContent=heading;
    const p=document.createElement('p');p.textContent=body;
    section.append(h,p);return section;
  }));
};
const dark=on=>{document.documentElement.classList.toggle('dark',on);$('privacyTheme').setAttribute('aria-pressed',String(on));};
dark(params.get('theme')==='dark'||(!params.has('theme')&&matchMedia('(prefers-color-scheme: dark)').matches));
$('privacyTheme').onclick=()=>dark(!document.documentElement.classList.contains('dark'));
lang.onchange=draw;draw();
})();

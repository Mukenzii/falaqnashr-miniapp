sed -i "s/^GOOGLE_CLIENT_IDS=.*/GOOGLE_CLIENT_IDS='334195392120-1shtd6bcpik24k14pjng7e0u7du3p4ga.apps.googleusercontent.com,334195392120-c3vske30skdjgltl63umeecfj74jk046.apps.googleusercontent.com,334195392120-1hu4d31klsopg41ur4kidfqnqsfqis2n.apps.googleusercontent.com'/g" /var/www/falaq-backend/.env
pm2 reload falaq-api

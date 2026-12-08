#!/bin/sh
# Export MySQL quotidien conservé 30 jours (cahier des charges § 14).
# Tâche planifiée Hostinger : 0 2 * * * /bin/sh /chemin/scripts/sauvegarde.sh
# Identifiants lus dans ~/.my.cnf (section [mysqldump]), jamais sur la ligne de commande.
set -eu
BASE="${1:-${DB_NAME:?Indiquez le nom de la base}}"
DEST="${BACKUP_DIR:-$HOME/sauvegardes}"
mkdir -p "$DEST"
chmod 700 "$DEST"
FICHIER="$DEST/$BASE-$(date +%Y-%m-%d).sql"
mysqldump --single-transaction --routines "$BASE" > "$FICHIER.tmp"
gzip -c "$FICHIER.tmp" > "$FICHIER.gz"
rm "$FICHIER.tmp"
find "$DEST" -name "$BASE-*.sql.gz" -mtime +30 -delete

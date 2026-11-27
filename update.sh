# ~/deploy-tours-erard.sh
#!/bin/bash



#!/bin/bash

RASPBERRY="renaud@192.168.1.16"
REMOTE_DIR="/var/www/tours-erard"
LOCAL_API="./api"
LOCAL_DIST="./dist"
VPN_CONFIG="/home/renaud/Documents/Renaud/Divers/config_openvpn_routed_renaud.ovpn"  # ← adapte ce chemin

echo "🔒 Connexion VPN..."
sudo openvpn --config "$VPN_CONFIG" --auth-user-pass ~/.vpn-credentials --daemon --log /tmp/vpn-deploy.log 2>&1 | grep -v "tun-ipv6"
sleep 5  # Attendre que le VPN soit établi

# Vérifier que le VPN est bien connecté
if ! ip addr show tun0 &>/dev/null; then
    echo "❌ VPN non connecté, abandon."
    exit 1
fi

echo "🚀 Déploiement en cours..."

# Envoyer les fichiers
echo "📦 Transfert des fichiers..."
rsync -az --delete --exclude='config.php' "$LOCAL_API/"  "$RASPBERRY:/home/renaud/tours-erard/api/"
rsync -az --delete "$LOCAL_DIST/" "$RASPBERRY:/home/renaud/tours-erard/dist/"

# Déplacer et corriger les permissions
echo "🔧 Mise en place..."
ssh "$RASPBERRY" bash << 'EOF'
  sudo cp -r /home/renaud/tours-erard/api /var/www/tours-erard/
  sudo cp -r /home/renaud/tours-erard/dist/* /var/www/tours-erard/
  sudo chown -R www-data:www-data /var/www/tours-erard/
  sudo chmod -R 755 /var/www/tours-erard/
  sudo chmod -R 775 /var/www/tours-erard/api/uploads/
  sudo systemctl restart php8.2-fpm
EOF

echo "✅ Déployé sur https://tours-erard.costadoat.fr"

# Couper le VPN
echo "🔓 Déconnexion VPN..."
sudo killall openvpn

echo "🎉 Terminé !"

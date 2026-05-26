#!/bin/bash
# Uso: sudo ./allow-ip.sh 1.2.3.4 "descrição"
#      sudo ./allow-ip.sh 1.2.3.0/24 "rede escritório"
#      sudo ./allow-ip.sh --list

NGINX_FILE="/etc/nginx/sites-enabled/amostras-ip"

if [[ "$1" == "--list" ]]; then
    echo "IPs liberados atualmente:"
    grep "allow" "$NGINX_FILE" | grep -v "127.0.0.1" | sed 's/.*allow //;s/;.*//'
    exit 0
fi

if [[ -z "$1" ]]; then
    echo "Uso: sudo $0 <IP ou CIDR> [\"descrição\"]"
    echo "      sudo $0 --list"
    echo ""
    echo "Exemplos:"
    echo "  sudo $0 1.2.3.4 \"celular fulano\""
    echo "  sudo $0 10.0.0.0/16 \"faixa operadora\""
    exit 1
fi

IP="$1"
DESC="${2:-adicionado em $(date '+%d/%m/%Y')}"

# Verifica se já existe
if grep -q "allow $IP;" "$NGINX_FILE"; then
    echo "✓ IP $IP já está liberado."
    exit 0
fi

# Adiciona antes do primeiro "deny all" no location /
python3 - << PY
path = "$NGINX_FILE"
with open(path, "r") as f:
    c = f.read()

marker = "deny  all;\n\n        proxy_pass"
new_line = "allow $IP;  # $DESC\n        "
if marker in c:
    c = c.replace(marker, new_line + marker, 1)
    with open(path, "w") as f:
        f.write(c)
    print("✓ IP $IP adicionado.")
else:
    print("ERRO: marcador não encontrado no arquivo nginx.")
    exit(1)
PY

# Testa e recarrega
nginx -t 2>&1 && nginx -s reload && echo "✓ Nginx recarregado." || echo "ERRO: verifique a config do nginx."

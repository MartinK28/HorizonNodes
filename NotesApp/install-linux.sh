#!/bin/bash
# Horizon Nodes — Linux Desktop Installer
set -e

APPIMAGE="$(dirname "$0")/release/Horizon Nodes-1.0.0.AppImage"
INSTALL_DIR="$HOME/.local/bin"
DESKTOP_DIR="$HOME/.local/share/applications"
ICON_DIR="$HOME/.local/share/icons/hicolor/256x256/apps"
ICON_SRC="$(dirname "$0")/public/Logo.png"

# 1. Make AppImage executable
chmod +x "$APPIMAGE"

# 2. Copy AppImage to ~/.local/bin
mkdir -p "$INSTALL_DIR"
cp "$APPIMAGE" "$INSTALL_DIR/horizon-nodes.AppImage"
chmod +x "$INSTALL_DIR/horizon-nodes.AppImage"

# 3. Copy icon
mkdir -p "$ICON_DIR"
cp "$ICON_SRC" "$ICON_DIR/horizon-nodes.png"

# 4. Create .desktop entry
mkdir -p "$DESKTOP_DIR"
cat > "$DESKTOP_DIR/horizon-nodes.desktop" << EOF
[Desktop Entry]
Name=Horizon Nodes
Comment=Offline Markdown Notes App
Exec=$INSTALL_DIR/horizon-nodes.AppImage
Icon=horizon-nodes
Terminal=false
Type=Application
Categories=Office;TextEditor;
StartupWMClass=horizon-nodes
EOF

# 5. Refresh desktop database
update-desktop-database "$DESKTOP_DIR" 2>/dev/null || true
gtk-update-icon-cache -f -t "$HOME/.local/share/icons/hicolor" 2>/dev/null || true

echo "✓ Horizon Nodes wurde installiert!"
echo "  Du findest es jetzt im App-Menü unter 'Office' oder kannst danach suchen."
echo ""
echo "  Zum Deinstallieren:"
echo "    rm '$INSTALL_DIR/horizon-nodes.AppImage'"
echo "    rm '$DESKTOP_DIR/horizon-nodes.desktop'"
echo "    rm '$ICON_DIR/horizon-nodes.png'"

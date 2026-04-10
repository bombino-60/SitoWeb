#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Cucina Silenziosa - Landing Page per Ristorante
Design Philosophy: Cucina Silenziosa
Canvas Creation - PDF Output
"""

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from reportlab.platypus import Paragraph
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from math import pi, cos, sin
import os

# Registra i font di sistema TrueType
font_dir = "/usr/share/fonts/truetype"
pdfmetrics.registerFont(TTFont('LiberationSans-Regular', os.path.join(font_dir, 'liberation/LiberationSans-Regular.ttf')))
pdfmetrics.registerFont(TTFont('LiberationSans-Bold', os.path.join(font_dir, 'liberation/LiberationSans-Bold.ttf')))
pdfmetrics.registerFont(TTFont('LiberationSerif-Regular', os.path.join(font_dir, 'liberation/LiberationSerif-Regular.ttf')))
pdfmetrics.registerFont(TTFont('DejaVuSans', os.path.join(font_dir, 'dejavu/DejaVuSans.ttf')))
pdfmetrics.registerFont(TTFont('DejaVuSerif', os.path.join(font_dir, 'dejavu/DejaVuSerif.ttf')))

# Color palette - Cucina Silenziosa
COLORS = {
    'cream': colors.Color(250/255, 248/255, 244/255),      # Farina setacciata
    'cream_dark': colors.Color(245/255, 242/255, 235/255),
    'ochre': colors.Color(218/255, 185/255, 120/255),      # Olio d'oliva
    'ochre_light': colors.Color(230/255, 210/255, 165/255),
    'terracotta': colors.Color(175/255, 95/255, 70/255),   # Teglie di cottura
    'terracotta_dark': colors.Color(145/255, 75/255, 55/255),
    'sage': colors.Color(140/255, 165/255, 145/255),       # Erbe fresche
    'sage_dark': colors.Color(115/255, 140/255, 120/255),
    'charcoal': colors.Color(45/255, 42/255, 40/255),      # Forno a legna
    'charcoal_light': colors.Color(75/255, 72/255, 68/255),
}

def create_pdf():
    width, height = A4
    
    # Crea il canvas
    c = canvas.Canvas("/workspace/ristorante-landing.pdf", pagesize=A4)
    
    # Sfondo cream
    c.setFillColor(COLORS['cream'])
    c.rect(0, 0, width, height, fill=True, stroke=False)
    
    # Elementi decorativi organici - forme morbide ispirate agli impasti
    # Cerchi sovrapposti con trasparenze simulate usando colori più chiari
    def draw_organic_circle(cx, cy, radius, base_color):
        # Simula trasparenza schiarendo il colore verso lo sfondo cream
        c.setFillColor(base_color)
        c.circle(cx, cy, radius, fill=True, stroke=False)
    
    # Pattern di cerchi che evocano bolle nell'impasto / texture naturale
    circles_config = [
        (width * 0.15, height * 0.85, 120, COLORS['ochre_light']),
        (width * 0.85, height * 0.15, 180, COLORS['sage']),
        (width * 0.25, height * 0.25, 90, COLORS['terracotta']),
        (width * 0.75, height * 0.75, 150, COLORS['ochre']),
        (width * 0.5, height * 0.5, 200, COLORS['cream_dark']),
        (width * 0.9, height * 0.9, 100, COLORS['sage_dark']),
        (width * 0.1, height * 0.1, 80, COLORS['terracotta_dark']),
    ]
    
    for cx, cy, r, color in circles_config:
        draw_organic_circle(cx, cy, r, color)
    
    # Linee sottili che evocano venature del marmo / grana del legno
    c.setStrokeColor(COLORS['ochre_light'])
    c.setLineWidth(0.5)
    
    # Linee rette diagonali sottili per texture
    for i in range(8):
        x_start = width * (0.1 + i * 0.1)
        c.line(x_start, height * 0.2, x_start + 30, height * 0.8)
    
    # Elemento grafico centrale - cerchio perfetto che rappresenta il piatto
    center_x = width / 2
    center_y = height / 2 + 40
    
    # Cerchio principale con bordo sottile
    c.setStrokeColor(COLORS['charcoal'])
    c.setLineWidth(1.5)
    c.circle(center_x, center_y, 140, fill=False, stroke=True)
    
    # Cerchio interno più sottile
    c.setStrokeColor(COLORS['ochre'])
    c.setLineWidth(0.8)
    c.circle(center_x, center_y, 120, fill=False, stroke=True)
    
    # Terzo cerchio decorativo
    c.setStrokeColor(COLORS['terracotta'])
    c.setLineWidth(0.5)
    c.circle(center_x, center_y, 100, fill=False, stroke=True)
    
    # Titolo principale - tipografia elegante
    c.setFillColor(COLORS['charcoal'])
    
    # Nome del ristorante
    c.setFont('DejaVuSerif', 56)
    title_width = c.stringWidth("OSTERIA", 'DejaVuSerif', 56)
    c.drawString(center_x - title_width / 2, center_y + 200, "OSTERIA")
    
    # Sottotitolo in Liberation Sans
    c.setFont('LiberationSans-Regular', 18)
    subtitle = "CUCINA • VINI • TRADIZIONE"
    subtitle_width = c.stringWidth(subtitle, 'LiberationSans-Regular', 18)
    c.setFillColor(COLORS['charcoal_light'])
    c.drawString(center_x - subtitle_width / 2, center_y + 175, subtitle)
    
    # Tagline elegante
    c.setFont('LiberationSans-Regular', 11)
    tagline = "Dove la tradizione incontra l'eccellenza"
    tagline_width = c.stringWidth(tagline, 'LiberationSans-Regular', 11)
    c.setFillColor(COLORS['terracotta_dark'])
    c.drawString(center_x - tagline_width / 2, center_y - 180, tagline)
    
    # Sezione informazioni - layout pulito e spazioso
    info_y = height * 0.28
    
    # Divisore sottile
    c.setStrokeColor(COLORS['ochre_light'])
    c.setLineWidth(1)
    c.line(width * 0.2, info_y + 40, width * 0.8, info_y + 40)
    
    # Orari
    c.setFont('LiberationSans-Bold', 10)
    c.setFillColor(COLORS['charcoal'])
    c.drawString(width * 0.25, info_y + 15, "ORARI")
    
    c.setFont('LiberationSans-Regular', 9)
    c.setFillColor(COLORS['charcoal_light'])
    orari_text = [
        "Mar - Gio: 19:00 - 23:00",
        "Ven - Sab: 19:00 - 00:00",
        "Dom: 12:00 - 15:00 | 19:00 - 23:00",
        "Lun: Chiuso"
    ]
    for i, line in enumerate(orari_text):
        c.drawString(width * 0.25, info_y - 5 - i * 18, line)
    
    # Contatti
    c.setFont('LiberationSans-Bold', 10)
    c.setFillColor(COLORS['charcoal'])
    c.drawString(width * 0.55, info_y + 15, "CONTATTI")
    
    c.setFont('LiberationSans-Regular', 9)
    c.setFillColor(COLORS['charcoal_light'])
    contatti_text = [
        "Via della Cucina 42, Milano",
        "+39 02 1234 5678",
        "info@osteria-cucinasilenziosa.it",
        "@osteria_cucinasilenziosa"
    ]
    for i, line in enumerate(contatti_text):
        c.drawString(width * 0.55, info_y - 5 - i * 18, line)
    
    # Call to action - Prenota ora
    c.setFillColor(COLORS['terracotta'])
    c.roundRect(width * 0.35, height * 0.15, width * 0.3, 35, 4, fill=True, stroke=False)
    
    c.setFillColor(COLORS['cream'])
    c.setFont('LiberationSans-Bold', 11)
    cta_text = "PRENOTA UN TAVOLO"
    cta_width = c.stringWidth(cta_text, 'LiberationSans-Bold', 11)
    c.drawString(width / 2 - cta_width / 2, height * 0.15 + 11, cta_text)
    
    # Elementi decorativi minimali agli angoli
    # Piccoli cerchi che evocano ingredienti / spezie
    corner_dots = [
        (width * 0.08, height * 0.92, COLORS['ochre']),
        (width * 0.12, height * 0.92, COLORS['terracotta']),
        (width * 0.08, height * 0.88, COLORS['sage']),
        (width * 0.92, height * 0.08, COLORS['ochre']),
        (width * 0.88, height * 0.08, COLORS['sage']),
        (width * 0.92, height * 0.12, COLORS['terracotta']),
    ]
    
    for dx, dy, color in corner_dots:
        c.setFillColor(color)
        c.circle(dx, dy, 3, fill=True, stroke=False)
    
    # Linea decorativa finale in basso
    c.setStrokeColor(COLORS['ochre_light'])
    c.setLineWidth(0.5)
    c.line(width * 0.4, height * 0.12, width * 0.6, height * 0.12)
    
    # Copyright minimo
    c.setFont('LiberationSans-Regular', 7)
    c.setFillColor(COLORS['charcoal_light'])
    copyright_text = "© 2024 Osteria Cucina Silenziosa — Artigianalità in ogni dettaglio"
    copyright_width = c.stringWidth(copyright_text, 'LiberationSans-Regular', 7)
    c.drawString(width / 2 - copyright_width / 2, height * 0.08, copyright_text)
    
    # Salva il PDF
    c.save()
    print("PDF creato con successo: /workspace/ristorante-landing.pdf")

if __name__ == "__main__":
    create_pdf()

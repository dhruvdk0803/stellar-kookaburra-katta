export interface Project {
  title: string;
  images: string[];
  description: string;
  materials: string[];
  category: string;
}

export const projects: Record<string, Project> = {
  '1': {
    title: 'Modern Kitchen Renovation',
    images: ['/images/gallery/sleek-kitchen-dark.png', '/images/gallery/sleek-kitchen-white.png'],
    description: 'Transformed a traditional kitchen into a sleek modern space using premium Sunmica laminates for cabinets and countertops. The gloss finish adds a luxurious touch while maintaining functionality and easy cleaning.',
    materials: ['Kridha 1mm Gloss Finish', 'Thermoluxe 1.3mm Premium'],
    category: 'Sunmica',
  },
  '2': {
    title: 'Office Louver Design',
    images: ['/images/gallery/modern-commercial.png', '/images/products/louvers/charcoal/gl-9407-room.png'],
    description: 'Custom louvers installed for natural light control and privacy in a corporate office. The textured finish complements the modern architecture while providing excellent acoustic properties.',
    materials: ['Charcoal Louvers', 'MDF Panels'],
    category: 'Panels',
  },
  '3': {
    title: 'Luxury Bedroom',
    images: ['/images/gallery/elegant-bedroom.png', '/images/gallery/warm-decor.png'],
    description: 'A serene and luxurious bedroom setup featuring warm wood-finish laminates and textured wall panels for a cozy yet sophisticated ambiance.',
    materials: ['Rockstar Premium Woodgrain', 'Pastel Louvers'],
    category: 'Sunmica',
  },
  '4': {
    title: 'Commercial Space',
    images: ['/images/products/louvers/charcoal/gl-9407-room.png', '/images/gallery/modern-commercial.png'],
    description: 'High-traffic commercial area designed with durable, scratch-resistant panels and striking charcoal louvers to create a memorable customer experience.',
    materials: ['Charcoal Louvers GL-9407', 'Acrylic Sheets'],
    category: 'Panels',
  },
  '5': {
    title: 'Cozy Living Room',
    images: ['/images/gallery/cozy-living.png', '/images/gallery/warm-decor.png'],
    description: 'A warm and inviting living room featuring beautiful wall paneling and custom entertainment unit laminates that serve as the focal point of the home.',
    materials: ['Flexible Louvers', 'Trustlam Pastels'],
    category: 'Panels',
  },
  '6': {
    title: 'Minimalist Kitchen',
    images: ['/images/gallery/sleek-kitchen-white.png', '/images/gallery/sleek-kitchen-dark.png'],
    description: 'Clean lines and bright spaces define this minimalist kitchen, utilizing high-gloss white laminates for an expansive, airy feel.',
    materials: ['Thermoluxe High Gloss White', 'Kridha Solid Colors'],
    category: 'Sunmica',
  }
};

/** Shop link for the project's main material. */
export const projectShopUrl = (project: Project) =>
  `/shop?category=${project.category === 'Panels' ? 'louvers-panels' : 'sunmica'}`;

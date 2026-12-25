export interface Post {
  title: string;
  excerpt: string;
  image: string;
  content: string;
  date: string;
  author: string;
  related: number[];
}

export const posts: Record<string, Post> = {
  '1': {
    title: 'Top Sunmica Trends for 2024',
    excerpt: 'Discover the latest in laminate designs and how they are transforming modern interiors.',
    image: '/images/gallery/sleek-kitchen-dark.png',
    content: `
      <p>Sunmica laminates continue to dominate interior design in 2024 with innovative textures and sustainable materials. Here's what architects and designers are loving this year.</p>
      
      <h2>Matte Finishes Take Center Stage</h2>
      <p>Goodbye gloss, hello matte! The subtle elegance of matte Sunmica is perfect for modern minimalist spaces. Brands like Rockstar offer durable options that resist fingerprints and maintain their look over time.</p>
      
      <h2>Sustainable Choices</h2>
      <p>With eco-conscious clients on the rise, recycled laminates and low-VOC options are trending. Trustlam's pastel collection combines sustainability with soft-touch finishes.</p>
      
      <h2>Textured Innovations</h2>
      <p>From wood-grain effects to stone textures, Sunmica is mimicking natural materials better than ever. Ideal for accent walls and furniture that feels premium without the premium price.</p>
      
      <p>Ready to incorporate these trends? Explore our collection and elevate your next project.</p>
    `,
    date: 'January 15, 2024',
    author: 'Design Team',
    related: [2, 3],
  },
  '2': {
    title: 'How to Choose Panels for Your Home',
    excerpt: 'A comprehensive guide to selecting the perfect panels for different rooms and aesthetics.',
    image: '/images/products/louvers/charcoal/gl-9407-room.png',
    content: `
      <p>Panels can transform any space, but choosing the right one depends on your needs. Here's a guide to help you decide between louvers, sheets, and more.</p>
      
      <h2>Louvers for Light Control</h2>
      <p>Aluminum or wooden louvers are perfect for windows and partitions. They offer privacy while allowing natural light to filter through.</p>
      
      <h2>Sheets for Versatility</h2>
      <p>PVC and acrylic sheets work great for false ceilings, wall cladding, and custom installations. Choose based on thickness and finish for your specific application.</p>
      
      <h2>Installation Tips</h2>
      <p>Always consult a professional for load-bearing panels. Proper installation ensures longevity and safety.</p>
    `,
    date: 'January 10, 2024',
    author: 'Interior Expert',
    related: [1, 3],
  },
  '3': {
    title: 'Sustainable Interior Materials',
    excerpt: 'Explore eco-friendly options with Sunmica and panels that do not compromise on luxury.',
    image: '/images/gallery/cozy-living.png',
    content: `
      <p>As environmental awareness grows, the demand for sustainable interior materials has skyrocketed. Here is how you can make eco-friendly choices without sacrificing style.</p>
      
      <h2>Eco-Friendly Laminates</h2>
      <p>Many modern laminates are now produced using recycled materials and sustainable manufacturing processes. Look for certifications that guarantee low emissions and responsible sourcing.</p>
      
      <h2>Longevity is Sustainability</h2>
      <p>Choosing high-quality, durable materials like premium Sunmica means less frequent replacements. A product that lasts 20 years is inherently more sustainable than one that needs replacing every 5 years.</p>
      
      <h2>Smart Paneling</h2>
      <p>Modern wall panels not only look great but can also provide excellent insulation, reducing the energy needed to heat or cool your home.</p>
    `,
    date: 'January 5, 2024',
    author: 'Eco Design Team',
    related: [1, 2],
  }
};

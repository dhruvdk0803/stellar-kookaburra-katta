import { Link } from 'react-router-dom';
import PageShell from '@/components/layout/PageShell';
import { posts } from '@/content/posts';

const Blog = () => (
  <PageShell title="Blog">
    <div className="wrap pb-20 pt-10 sm:pt-14">
      <h1 className="display text-5xl sm:text-6xl">Blog</h1>
      <ul className="mt-10 border-t border-gray-200">
        {Object.entries(posts).map(([id, post]) => (
          <li key={id} className="border-b border-gray-200">
            <Link to={`/blog/${id}`} className="group grid items-center gap-5 py-7 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-10">
              <img src={post.image} alt="" loading="lazy" decoding="async" className="aspect-[16/10] w-full rounded-md object-cover" />
              <div>
                <h2 className="title text-2xl underline-offset-4 group-hover:underline sm:text-3xl">{post.title}</h2>
                <p className="mt-3 max-w-xl text-lg leading-relaxed text-gray-700">{post.excerpt}</p>
                <p className="mt-3 text-gray-600">{post.date}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  </PageShell>
);

export default Blog;

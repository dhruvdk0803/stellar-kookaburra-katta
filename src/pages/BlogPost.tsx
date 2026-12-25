import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import PageShell from '@/components/layout/PageShell';
import { posts } from '@/content/posts';
import NotFound from './NotFound';

const BlogPost = () => {
  const { id = '' } = useParams<{ id: string }>();
  const post = Object.prototype.hasOwnProperty.call(posts, id) ? posts[id] : undefined;
  useEffect(() => { window.scrollTo(0, 0); }, [id]);
  if (!post) return <NotFound />;

  return (
    <PageShell title={post.title}>
      <article className="wrap pb-16 pt-7 sm:pt-10">
        <Link to="/blog" className="link">All posts</Link>
        <h1 className="display mt-4 max-w-4xl text-4xl sm:text-6xl">{post.title}</h1>
        <p className="mt-4 text-gray-600">{post.date}, {post.author}</p>
        <img src={post.image} alt="" className="mt-8 aspect-[16/9] w-full rounded-md object-cover lg:aspect-[21/9]" />
        <div
          className="mx-auto mt-10 max-w-2xl text-lg leading-relaxed text-gray-700 sm:text-xl sm:leading-relaxed [&_h2]:mb-2 [&_h2]:mt-9 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:leading-tight [&_h2]:text-gray-900 [&_p+p]:mt-5"
          // Our own text from src/content/posts.ts, never user input.
          dangerouslySetInnerHTML={{ __html: post.content }}
        />
      </article>
      <section aria-labelledby="more-posts" className="wrap border-t border-gray-200 py-12">
        <h2 id="more-posts" className="title mb-6 text-2xl">Read next</h2>
        <ul className="grid gap-6 sm:grid-cols-2">
          {post.related.map((related) => posts[String(related)] && (
            <li key={related}>
              <Link to={`/blog/${related}`} className="group block">
                <img src={posts[String(related)].image} alt="" loading="lazy" className="aspect-[16/9] w-full rounded-md object-cover" />
                <h3 className="mt-3 text-xl font-semibold underline-offset-4 group-hover:underline">{posts[String(related)].title}</h3>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </PageShell>
  );
};

export default BlogPost;

import { Link } from 'react-router-dom';
import PageShell from '@/components/layout/PageShell';
import { projects } from '@/content/projects';
import { cn } from '@/lib/utils';

const Projects = () => (
  <PageShell title="Projects">
    <div className="wrap pb-20 pt-10 sm:pt-14">
      <h1 className="display text-5xl sm:text-6xl">Projects</h1>
      <p className="mt-4 max-w-lg text-lg text-gray-700">Rooms put together with laminates and panels, with the materials listed for each one.</p>
      <ul className="mt-10 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-6">
        {Object.entries(projects).map(([id, project], index) => {
          const wide = index % 5 < 2;
          return (
            <li key={id} className={cn(wide ? 'lg:col-span-3' : 'lg:col-span-2', index === 5 && 'lg:col-span-6')}>
              <Link to={`/projects/${id}`} className="group block">
                <div className={cn('overflow-hidden rounded-md bg-gray-100', index === 5 ? 'aspect-[4/3] lg:aspect-[21/9]' : 'aspect-[4/3]')}>
                  <img src={project.images[0]} alt="" loading={index < 2 ? 'eager' : 'lazy'} decoding="async" className="h-full w-full object-cover transition-transform duration-500 ease-out [@media(hover:hover)]:group-hover:scale-[1.02]" />
                </div>
                <h2 className="mt-3 text-xl font-semibold leading-snug underline-offset-4 group-hover:underline">{project.title}</h2>
                <p className="mt-0.5 text-gray-600">{project.materials.join(', ')}</p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  </PageShell>
);

export default Projects;

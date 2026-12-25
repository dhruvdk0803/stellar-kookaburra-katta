import { Link, useParams } from 'react-router-dom';
import PageShell from '@/components/layout/PageShell';
import WhatsAppIcon from '@/components/WhatsAppIcon';
import { projects, projectShopUrl } from '@/content/projects';
import { whatsappLink } from '@/lib/site';
import NotFound from './NotFound';

const ProjectDetail = () => {
  const { id = '' } = useParams<{ id: string }>();
  const project = Object.prototype.hasOwnProperty.call(projects, id) ? projects[id] : undefined;
  if (!project) return <NotFound />;

  return (
    <PageShell title={project.title}>
      <article className="wrap pb-20 pt-7 sm:pt-10">
        <Link to="/projects" className="link">All projects</Link>
        <h1 className="display mt-4 text-4xl sm:text-6xl">{project.title}</h1>
        <div className="mt-8 grid gap-2 sm:grid-cols-2">
          {project.images.map((image, index) => (
            <img key={image} src={image} alt={`${project.title}, view ${index + 1}`} className="aspect-[4/3] w-full rounded-md object-cover" />
          ))}
        </div>
        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-16">
          <p className="max-w-2xl text-pretty text-xl leading-relaxed text-gray-700">{project.description}</p>
          <aside aria-labelledby="project-materials">
            <h2 id="project-materials" className="title text-xl">Materials used</h2>
            <ul className="mt-3 border-t border-gray-200">
              {project.materials.map((material) => <li key={material} className="border-b border-gray-200 py-2.5 font-medium">{material}</li>)}
            </ul>
            <div className="mt-5 flex flex-col gap-2.5">
              <Link to={projectShopUrl(project)} className="btn btn-signal">Shop {project.category === 'Panels' ? 'louvers and panels' : 'laminates'}</Link>
              <a href={whatsappLink(`Hi Katta Interiors, I like the "${project.title}" project. Can you help me with something similar?`)} target="_blank" rel="noopener noreferrer" className="btn btn-line"><WhatsAppIcon />Ask about this look</a>
            </div>
          </aside>
        </div>
      </article>
    </PageShell>
  );
};

export default ProjectDetail;

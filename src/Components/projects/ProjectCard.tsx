import React from 'react';
import { Link } from 'react-router-dom';
import { Project } from '../../api/project-api';
import ProjectLinks from './ProjectLinks';
import './ProjectCard.css';

interface ProjectCardProps {
  project: Project;
}

/** A project as a compact row, used in the home page's Projects section. */
const ProjectCard: React.FC<ProjectCardProps> = ({ project }) => {
  const { id, title, summary, tech, timeframe, photos } = project;
  const cover = photos[0];

  return (
    <article className={`project-card${cover ? ' has-thumb' : ''}`}>
      <div className="project-card-body">
        <div className="project-card-heading">
          <h3 className="project-title">
            <Link to={`/projects/${id}`}>{title}</Link>
          </h3>
          {timeframe && <span className="project-timeframe">{timeframe}</span>}
        </div>

        {summary && <p className="project-summary">{summary}</p>}

        {tech.length > 0 && (
          <ul className="project-tech" aria-label={`${title} tech stack`}>
            {tech.map(item => (
              <li key={item} className="project-tech-item">
                {item}
              </li>
            ))}
          </ul>
        )}

        <ProjectLinks project={project} />
      </div>

      {cover && (
        <Link to={`/projects/${id}`} className="project-thumb" tabIndex={-1} aria-hidden="true">
          <img src={cover.url} alt="" loading="lazy" decoding="async" />
        </Link>
      )}
    </article>
  );
};

export default ProjectCard;

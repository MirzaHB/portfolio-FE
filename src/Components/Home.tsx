import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ProjectCard from './projects/ProjectCard';
import MahoragaFigure from './MahoragaFigure';
import { getProjectsOrFallback, Project } from '../api/project-api';
import './Home.css';

interface Trait {
  title: string;
  text: string;
}

const TRAITS: Trait[] = [
  {
    title: 'Curious thinker',
    text: "I'm endlessly curious about how things work at their core, diving into the smallest details that make everything tick.",
  },
  {
    title: 'Full-stack developer',
    text: 'Building and hosting web applications from scratch, both frontend and backend, gives me the thrill of creating something people can interact with.',
  },
  {
    title: 'Continuous learner',
    text: 'I constantly experiment with new technologies and frameworks in my free time, pushing my skills further through self-directed learning.',
  },
  {
    title: 'Creative problem solver',
    text: 'Software engineering lets me combine creativity and logic, which keeps me excited about the field every day.',
  },
  {
    title: 'Low-level enthusiast',
    text: 'Low-level programming fascinates me. Understanding the foundations of operating systems and modern languages shapes how I write code.',
  },
];

interface Job {
  dates: string;
  role: string;
  org: string;
  summary: string;
  points?: string[];
  stack: string[];
}

const JOBS: Job[] = [
  {
    dates: 'May 2025 – now',
    role: 'Software Engineer Intern',
    org: 'Canadian UAVs',
    summary:
      'Building the Sparrowhawk Radar system, a multi-sensor fusion platform that combines distributed radars with computer vision and predictive modeling for autonomous flight planning, on a domain-driven design architecture.',
    points: [
      'Shipped end-to-end features for the real-time radar monitoring platform in C#/.NET, Blazor and SignalR, owning work from the database layer to the operator UI.',
      'Engineered a single-pass streaming aggregation pipeline over 1M+ time-series records per query, powering interactive dashboards and Leaflet geospatial views with multi-criteria filtering.',
      'Built a buffered data-loading layer with look-ahead prefetching and overlap detection, cutting redundant queries and keeping playback smooth across large historical datasets.',
      'Worked on the core detection and tracking engine, including Kalman filtering.',
    ],
    stack: ['C#', 'Blazor', 'SignalR', 'Leaflet', 'Azure'],
  },
  {
    dates: 'Jan – Aug 2024',
    role: 'Software Engineer Intern',
    org: 'Symend',
    summary:
      'Worked across the full stack of a microservices platform that manages customer engagement through behavioural science, serving millions of customers for major companies such as American Express, Telus, and BMO.',
    points: [
      'Built a text editor feature that sends written copy to an AI model and rewrites it to match a tone selected by the user.',
      'Implemented search and pagination over a large list of items.',
      'Configured scoped and singleton lifetimes in the .NET DI container, improving testability and separation of concerns across event handlers.',
      'Wrote frontend tests with Playwright and backend tests with TUnit.',
    ],
    stack: ['C#', 'TypeScript', 'Docker', 'Playwright', 'TUnit'],
  },
  {
    dates: 'Oct 2022 – Jan 2024',
    role: 'Software Engineer',
    org: 'Schulich UAVs Club',
    summary:
      "Developed software systems for unmanned aerial vehicle operations at the University of Calgary's UAV club.",
    stack: ['Python', 'JavaScript'],
  },
  {
    dates: 'Graduating April 2027',
    role: "Bachelor's degree",
    org: 'University of Calgary',
    summary: 'Bachelor of Science in Software Engineering, with coursework in networked systems, algorithms and object-oriented programming.',
    stack: [],
  },
];

const Home: React.FC = () => {
  const [projects, setProjects] = useState<Project[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    getProjectsOrFallback().then(list => {
      if (!cancelled) setProjects(list);
    });
    return () => { cancelled = true; };
  }, []);

  // The first three featured projects; if none are marked featured, the first three.
  const featured = projects?.filter(p => p.featured) ?? [];
  const featuredProjects = (featured.length > 0 ? featured : projects ?? []).slice(0, 3);
  const hasMoreProjects = (projects?.length ?? 0) > featuredProjects.length;

  return (
    <div className="home page">
      <header className="intro">
        <img src="/MEpfp.webp" alt="Hassan Baig" className="intro-photo" />
        <div className="intro-text">
          <h1 className="intro-statement">
            I'm Hassan. I build software, take{' '}
            <Link to="/photos" className="text-link">photos</Link>, and{' '}
            <Link to="/blog" className="text-link">write</Link> about whatever I'm into.
          </h1>
          <p className="intro-aside">
            Software engineering student at the University of Calgary. Coffee-addicted,
            animal-loving, and always wanting to know how things work underneath.
          </p>
        </div>
      </header>

      <section id="about" className="home-section" aria-labelledby="about-heading">
        <div className="home-section-label">
          <h2 id="about-heading">About</h2>
          <MahoragaFigure />
        </div>
        <ul className="traits">
          {TRAITS.map(trait => (
            <li key={trait.title} className="trait">
              <h3>{trait.title}</h3>
              <p>{trait.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="experience" className="home-section" aria-labelledby="experience-heading">
        <div className="home-section-label">
          <h2 id="experience-heading">Experience</h2>
        </div>
        <ol className="jobs">
          {JOBS.map(job => (
            <li key={`${job.org}-${job.dates}`} className="job">
              <p className="job-dates">{job.dates}</p>
              <div className="job-body">
                <h3 className="job-role">
                  {job.role}
                  <span className="job-org">{job.org}</span>
                </h3>
                <p className="job-summary">{job.summary}</p>
                {job.points && (
                  <ul className="job-points">
                    {job.points.map(point => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                )}
                {job.stack.length > 0 && (
                  <p className="job-stack">{job.stack.join(', ')}</p>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section id="projects" className="home-section" aria-labelledby="projects-heading">
        <div className="home-section-label">
          <h2 id="projects-heading">Projects</h2>
          {hasMoreProjects && (
            <Link to="/projects" className="home-section-more">
              See all {projects!.length}
            </Link>
          )}
        </div>
        <div className="project-list">
          {featuredProjects.map(project => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      </section>

      <section id="contact" className="home-section" aria-labelledby="contact-heading">
        <div className="home-section-label">
          <h2 id="contact-heading">Contact</h2>
        </div>
        <div className="contact">
          <p className="contact-lead">
            I'm always open to interesting conversations and new opportunities. You can find
            me on{' '}
            <a
              href="https://www.linkedin.com/in/mirza-hassan-baig-a33780229/"
              className="text-link"
              target="_blank"
              rel="noopener noreferrer"
            >
              LinkedIn
            </a>
            , and my code lives on{' '}
            <a
              href="https://github.com/MirzaHB"
              className="text-link"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub
            </a>
            .
          </p>
        </div>
      </section>
    </div>
  );
};

export default Home;

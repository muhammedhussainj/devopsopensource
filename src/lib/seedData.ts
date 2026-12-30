import type { IconKey } from '../types/devops';

export const STARTER_SECTIONS: Array<{
  id: string;
  title: string;
  description: string;
  iconKey: IconKey;
  order: number;
}> = [
  {
    id: 'devops',
    title: 'DevOps',
    description: 'Core culture, practices, and lifecycle workflows uniting development and operations.',
    iconKey: 'layers',
    order: 1,
  },
  {
    id: 'linux',
    title: 'Linux',
    description: 'Shell commands, file permissions, systemd services, and server administration basics.',
    iconKey: 'terminal',
    order: 2,
  },
  {
    id: 'git-github',
    title: 'Git & GitHub',
    description: 'Version control fundamentals, branching strategies, pull requests, and collaboration.',
    iconKey: 'git',
    order: 3,
  },
  {
    id: 'docker',
    title: 'Docker',
    description: 'Packaging apps into portable containers with Dockerfiles, volumes, and Compose.',
    iconKey: 'box',
    order: 4,
  },
  {
    id: 'kubernetes',
    title: 'Kubernetes',
    description: 'Orchestrating containers with Pods, Deployments, Services, and ConfigMaps.',
    iconKey: 'ship',
    order: 5,
  },
  {
    id: 'jenkins',
    title: 'Jenkins',
    description: 'Building automated build, test, and deployment pipelines with Jenkinsfiles.',
    iconKey: 'workflow',
    order: 6,
  },
  {
    id: 'aws',
    title: 'AWS',
    description: 'Essential cloud services including EC2, S3, IAM, VPC networking, and CloudWatch.',
    iconKey: 'cloud',
    order: 7,
  },
  {
    id: 'ci-cd',
    title: 'CI/CD',
    description: 'Continuous integration and delivery concepts for fast, reliable software releases.',
    iconKey: 'repeat',
    order: 8,
  },
  {
    id: 'terraform',
    title: 'Terraform',
    description: 'Infrastructure as Code workflows using declarative HCL modules and remote state.',
    iconKey: 'server',
    order: 9,
  },
  {
    id: 'ansible',
    title: 'Ansible',
    description: 'Agentless configuration management and server automation with YAML playbooks.',
    iconKey: 'settings',
    order: 10,
  },
];

export const STARTER_SUBSECTIONS: Array<{
  id: string;
  sectionId: string;
  title: string;
  description: string;
  order: number;
}> = [
  { id: 'devops-fundamentals', sectionId: 'devops', title: 'Fundamentals', description: 'Understanding the DevOps lifecycle.', order: 1 },
  { id: 'linux-commands', sectionId: 'linux', title: 'Essential Commands', description: 'Everyday navigation and file handling.', order: 1 },
  { id: 'linux-permissions', sectionId: 'linux', title: 'Users & Permissions', description: 'Managing ownership and chmod flags.', order: 2 },
  { id: 'git-basics', sectionId: 'git-github', title: 'Core Workflow', description: 'Stage, commit, branch, and push safely.', order: 1 },
  { id: 'docker-images', sectionId: 'docker', title: 'Images & Dockerfiles', description: 'Writing lean multi-stage container builds.', order: 1 },
  { id: 'docker-compose', sectionId: 'docker', title: 'Docker Compose', description: 'Running multi-container local stacks.', order: 2 },
  { id: 'k8s-core', sectionId: 'kubernetes', title: 'Core Objects', description: 'Pods, Deployments, and Services.', order: 1 },
  { id: 'jenkins-pipelines', sectionId: 'jenkins', title: 'Declarative Pipelines', description: 'Structuring Jenkinsfile stages.', order: 1 },
  { id: 'aws-basics', sectionId: 'aws', title: 'Core Services', description: 'IAM, EC2, and S3 starting points.', order: 1 },
  { id: 'terraform-hcl', sectionId: 'terraform', title: 'State & Modules', description: 'Plan, apply, and organize HCL code.', order: 1 },
];

export const STARTER_LESSONS: Array<{
  id: string;
  sectionId: string;
  subsectionId: string;
  title: string;
  description: string;
}> = [];

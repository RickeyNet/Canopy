/**
 * Bundled course packs: boot.dev (the Backend (Go) path in path order, then the courses each later path adds:
 * Backend (TypeScript), DevOps, Data Analyst,
 * then the single courses that are in no path), freeCodeCamp, Mimo, then CBT Nuggets (one per course whose exam has a bundled cert pack). To add one, see the add-cert-pack skill.
 */
import type { CoursePack } from "../types";
import bootdevLearnPythonBeginners from "./bootdev-learn-python-beginners.json";
import bootdevLearnLinux from "./bootdev-learn-linux.json";
import bootdevBuildBookbotPython from "./bootdev-build-bookbot-python.json";
import bootdevLearnGit from "./bootdev-learn-git.json";
import bootdevLearnObjectOrientedProgrammingPython from "./bootdev-learn-object-oriented-programming-python.json";
import bootdevBuildAsteroidsPython from "./bootdev-build-asteroids-python.json";
import bootdevLearnFunctionalProgrammingPython from "./bootdev-learn-functional-programming-python.json";
import bootdevBuildAiAgentPython from "./bootdev-build-ai-agent-python.json";
import bootdevLearnDataStructuresAndAlgorithmsPython from "./bootdev-learn-data-structures-and-algorithms-python.json";
import bootdevBuildStaticSiteGeneratorPython from "./bootdev-build-static-site-generator-python.json";
import bootdevBuildPersonalProject1 from "./bootdev-build-personal-project-1.json";
import bootdevLearnGolang from "./bootdev-learn-golang.json";
import bootdevLearnHttpClientsGolang from "./bootdev-learn-http-clients-golang.json";
import bootdevBuildPokedexCliGolang from "./bootdev-build-pokedex-cli-golang.json";
import bootdevLearnSql from "./bootdev-learn-sql.json";
import bootdevBuildBlogAggregatorGolang from "./bootdev-build-blog-aggregator-golang.json";
import bootdevLearnHttpServersGolang from "./bootdev-learn-http-servers-golang.json";
import bootdevLearnFileServersS3CloudfrontGolang from "./bootdev-learn-file-servers-s3-cloudfront-golang.json";
import bootdevLearnDocker from "./bootdev-learn-docker.json";
import bootdevLearnWebSecurityGolang from "./bootdev-learn-web-security-golang.json";
import bootdevLearnPubSubRabbitmqGolang from "./bootdev-learn-pub-sub-rabbitmq-golang.json";
import bootdevLearnAiCoding from "./bootdev-learn-ai-coding.json";
import bootdevBuildCapstoneProject from "./bootdev-build-capstone-project.json";
import bootdevLearnJobSearch from "./bootdev-learn-job-search.json";
import bootdevLearnJavascript from "./bootdev-learn-javascript.json";
import bootdevLearnTypescript from "./bootdev-learn-typescript.json";
import bootdevLearnHttpClientsTypescript from "./bootdev-learn-http-clients-typescript.json";
import bootdevBuildPokedexCliTypescript from "./bootdev-build-pokedex-cli-typescript.json";
import bootdevBuildBlogAggregatorTypescript from "./bootdev-build-blog-aggregator-typescript.json";
import bootdevLearnHttpServersTypescript from "./bootdev-learn-http-servers-typescript.json";
import bootdevLearnFileServersS3CloudfrontTypescript from "./bootdev-learn-file-servers-s3-cloudfront-typescript.json";
import bootdevLearnWebSecurityTypescript from "./bootdev-learn-web-security-typescript.json";
import bootdevLearnPubSubRabbitmqTypescript from "./bootdev-learn-pub-sub-rabbitmq-typescript.json";
import bootdevLearnLoggingObservabilityGolang from "./bootdev-learn-logging-observability-golang.json";
import bootdevLearnAws from "./bootdev-learn-aws.json";
import bootdevLearnCiCdGithubDockerGolang from "./bootdev-learn-ci-cd-github-docker-golang.json";
import bootdevLearnKubernetes from "./bootdev-learn-kubernetes.json";
import bootdevLearnHttpClientsPython from "./bootdev-learn-http-clients-python.json";
import bootdevBuildWebScraperPython from "./bootdev-build-web-scraper-python.json";
import bootdevLearnPandas from "./bootdev-learn-pandas.json";
import bootdevLearnPowerBi from "./bootdev-learn-power-bi.json";
import bootdevLearnRetrievalAugmentedGeneration from "./bootdev-learn-retrieval-augmented-generation.json";
import bootdevLearnC from "./bootdev-learn-c.json";
import bootdevLearnMemoryManagementC from "./bootdev-learn-memory-management-c.json";
import bootdevLearnHttpProtocolGolang from "./bootdev-learn-http-protocol-golang.json";
import bootdevLearnCryptographyGolang from "./bootdev-learn-cryptography-golang.json";
import bootdevLearnGit2 from "./bootdev-learn-git-2.json";
import bootdevLearnDataStructuresAndAlgorithmsPython2 from "./bootdev-learn-data-structures-and-algorithms-python-2.json";
import bootdevBuildMazeSolverPython from "./bootdev-build-maze-solver-python.json";
import bootdevBuildWebScraperGolang from "./bootdev-build-web-scraper-golang.json";
import bootdevBuildWebScraperTypescript from "./bootdev-build-web-scraper-typescript.json";
import bootdevLearnCiCdGithubDockerTypescript from "./bootdev-learn-ci-cd-github-docker-typescript.json";
import bootdevBuildPersonalProject2 from "./bootdev-build-personal-project-2.json";
import fccResponsiveWebDesignV9 from "./fcc-responsive-web-design-v9.json";
import fccJavascriptV9 from "./fcc-javascript-v9.json";
import fccFrontEndLibrariesV9 from "./fcc-front-end-libraries-v9.json";
import fccPythonV9 from "./fcc-python-v9.json";
import mimoLearnPython from "./mimo-learn-python.json";
import mimoAiAgents from "./mimo-ai-agents.json";
import mimoHowAiWorks from "./mimo-how-ai-works.json";
import mimoLearnHtml from "./mimo-learn-html.json";
import mimoLearnCss from "./mimo-learn-css.json";
import mimoLearnJavascript from "./mimo-learn-javascript.json";
import mimoLearnTypescript from "./mimo-learn-typescript.json";
import mimoLearnReact from "./mimo-learn-react.json";
import mimoLearnSql from "./mimo-learn-sql.json";
import mimoLearnSwiftProgramming from "./mimo-learn-swift-programming.json";
import mimoMachineLearningWithPython from "./mimo-machine-learning-with-python.json";
import mimoBackEndDevelopment from "./mimo-back-end-development.json";
import mimoFrontEndDevelopment from "./mimo-front-end-development.json";
import mimoFullStackDevelopment from "./mimo-full-stack-development.json";
import cbtnArubaSwitchingAssocHpe6A86 from "./cbtn-aruba-switching-assoc-hpe6-a86.json";
import cbtnArubaSwitchingProHpe7A08 from "./cbtn-aruba-switching-pro-hpe7-a08.json";
import cbtnAwsClfC02 from "./cbtn-aws-clf-c02.json";
import cbtnAwsSaaC03 from "./cbtn-aws-saa-c03.json";
import cbtnCcna200301 from "./cbtn-ccna-200-301.json";
import cbtnCcnaauto200901 from "./cbtn-ccnaauto-200-901.json";
import cbtnEncor350401 from "./cbtn-encor-350-401.json";
import cbtnScor350701 from "./cbtn-scor-350-701.json";
import cbtnSncf300710 from "./cbtn-sncf-300-710.json";
import cbtnSise300715 from "./cbtn-sise-300-715.json";
import cbtnAplus2201201 from "./cbtn-aplus-220-1201.json";
import cbtnAplus2201202 from "./cbtn-aplus-220-1202.json";
import cbtnNetplusN10009 from "./cbtn-netplus-n10-009.json";
import cbtnCloudplusCv0004 from "./cbtn-cloudplus-cv0-004.json";
import cbtnCysaCs0004 from "./cbtn-cysa-cs0-004.json";
import cbtnDataplusDa0002 from "./cbtn-dataplus-da0-002.json";
import cbtnLinuxplusXk0006 from "./cbtn-linuxplus-xk0-006.json";
import cbtnPentestPt0003 from "./cbtn-pentest-pt0-003.json";
import cbtnSecurityxCas005 from "./cbtn-securityx-cas-005.json";
import cbtnServerplusSk0005 from "./cbtn-serverplus-sk0-005.json";

export const COURSE_PACKS = [
  bootdevLearnPythonBeginners,
  bootdevLearnLinux,
  bootdevBuildBookbotPython,
  bootdevLearnGit,
  bootdevLearnObjectOrientedProgrammingPython,
  bootdevBuildAsteroidsPython,
  bootdevLearnFunctionalProgrammingPython,
  bootdevBuildAiAgentPython,
  bootdevLearnDataStructuresAndAlgorithmsPython,
  bootdevBuildStaticSiteGeneratorPython,
  bootdevBuildPersonalProject1,
  bootdevLearnGolang,
  bootdevLearnHttpClientsGolang,
  bootdevBuildPokedexCliGolang,
  bootdevLearnSql,
  bootdevBuildBlogAggregatorGolang,
  bootdevLearnHttpServersGolang,
  bootdevLearnFileServersS3CloudfrontGolang,
  bootdevLearnDocker,
  bootdevLearnWebSecurityGolang,
  bootdevLearnPubSubRabbitmqGolang,
  bootdevLearnAiCoding,
  bootdevBuildCapstoneProject,
  bootdevLearnJobSearch,
  bootdevLearnJavascript,
  bootdevLearnTypescript,
  bootdevLearnHttpClientsTypescript,
  bootdevBuildPokedexCliTypescript,
  bootdevBuildBlogAggregatorTypescript,
  bootdevLearnHttpServersTypescript,
  bootdevLearnFileServersS3CloudfrontTypescript,
  bootdevLearnWebSecurityTypescript,
  bootdevLearnPubSubRabbitmqTypescript,
  bootdevLearnLoggingObservabilityGolang,
  bootdevLearnAws,
  bootdevLearnCiCdGithubDockerGolang,
  bootdevLearnKubernetes,
  bootdevLearnHttpClientsPython,
  bootdevBuildWebScraperPython,
  bootdevLearnPandas,
  bootdevLearnPowerBi,
  bootdevLearnRetrievalAugmentedGeneration,
  bootdevLearnC,
  bootdevLearnMemoryManagementC,
  bootdevLearnHttpProtocolGolang,
  bootdevLearnCryptographyGolang,
  bootdevLearnGit2,
  bootdevLearnDataStructuresAndAlgorithmsPython2,
  bootdevBuildMazeSolverPython,
  bootdevBuildWebScraperGolang,
  bootdevBuildWebScraperTypescript,
  bootdevLearnCiCdGithubDockerTypescript,
  bootdevBuildPersonalProject2,
  fccResponsiveWebDesignV9,
  fccJavascriptV9,
  fccFrontEndLibrariesV9,
  fccPythonV9,
  mimoLearnPython,
  mimoAiAgents,
  mimoHowAiWorks,
  mimoLearnHtml,
  mimoLearnCss,
  mimoLearnJavascript,
  mimoLearnTypescript,
  mimoLearnReact,
  mimoLearnSql,
  mimoLearnSwiftProgramming,
  mimoMachineLearningWithPython,
  mimoBackEndDevelopment,
  mimoFrontEndDevelopment,
  mimoFullStackDevelopment,
  cbtnArubaSwitchingAssocHpe6A86,
  cbtnArubaSwitchingProHpe7A08,
  cbtnAwsClfC02,
  cbtnAwsSaaC03,
  cbtnCcna200301,
  cbtnCcnaauto200901,
  cbtnEncor350401,
  cbtnScor350701,
  cbtnSncf300710,
  cbtnSise300715,
  cbtnAplus2201201,
  cbtnAplus2201202,
  cbtnNetplusN10009,
  cbtnCloudplusCv0004,
  cbtnCysaCs0004,
  cbtnDataplusDa0002,
  cbtnLinuxplusXk0006,
  cbtnPentestPt0003,
  cbtnSecurityxCas005,
  cbtnServerplusSk0005,
] as CoursePack[];

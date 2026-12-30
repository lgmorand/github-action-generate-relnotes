# github-action-generate-relnotes


## WARNING !!!

They updated the version of @actions/github AFTER the publication of the book. Depending on the version of the NPM module, the method is not exactly the same

| version | signature |
|--|---|
|4.X|octokit.repos.createRelease()|
|5.X and later|octokit.rest.repos.createRelease()|

## Description

Sample GitHub Action to generate release notes based on commits

The action runs the committed `dist/index.js` bundle, which includes its runtime
dependencies. After modifying the TypeScript source, run `npm ci` followed by
`npm run build`, then commit the updated `js/` and `dist/` files. Run
`npm test` to verify the bundle without an installed `node_modules` directory.

``` yaml
- uses: actions/checkout@v7
  with:
    fetch-depth: 0

- name: Generate release + changelog
  id: relnotes
  uses: ./
  with:
    githubToken: ${{ secrets.GITHUB_TOKEN }}
    newTag: ${{ inputs.tag }}
    generateArtifact: true # optional, false by default
```


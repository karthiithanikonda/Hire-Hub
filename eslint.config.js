import js from '@eslint/js'
import hooks from 'eslint-plugin-react-hooks'
import globals from 'globals'

// ESLint alone does not see that <Name /> uses a variable. This small rule tells it.
const jsxUses = {
  rules: {
    'mark-used': {
      create: (context) => ({
        JSXOpeningElement(node) {
          let name = node.name
          while (name.type === 'JSXMemberExpression') name = name.object
          if (name.type === 'JSXIdentifier') context.sourceCode.markVariableAsUsed(name.name, node)
        },
      }),
    },
  },
}

export default [
  { ignores: ['dist', 'node_modules'] },
  js.configs.recommended,
  { rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } },
  { files: ['server/**', 'test/**', '*.js'], languageOptions: { globals: globals.node } },
  {
    files: ['client/**'],
    plugins: { jsx: jsxUses, 'react-hooks': hooks },
    languageOptions: { globals: globals.browser, parserOptions: { ecmaFeatures: { jsx: true } } },
    rules: { 'jsx/mark-used': 'error', 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'error' },
  },
]

import { stylesMode } from '../../styles';

// ----------------------------------------------------------------------

const darkHeadingGradient = {
  [stylesMode.dark]: {
    backgroundImage: 'linear-gradient(45deg, #ff9a9e 0%, #fad0c4 100%)',
    backgroundSize: '100% 100%',
    backgroundClip: 'text',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
  },
};

// ----------------------------------------------------------------------

const MuiTypography = {
  /** **************************************
   * STYLE
   *************************************** */
  styleOverrides: {
    paragraph: ({ theme }) => ({ marginBottom: theme.spacing(2) }),
    gutterBottom: ({ theme }) => ({ marginBottom: theme.spacing(1) }),
    h1: darkHeadingGradient,
    h2: darkHeadingGradient,
    h3: darkHeadingGradient,
    h4: darkHeadingGradient,
    h5: darkHeadingGradient,
    h6: darkHeadingGradient,
  },
};

// ----------------------------------------------------------------------

export const typography = { MuiTypography };

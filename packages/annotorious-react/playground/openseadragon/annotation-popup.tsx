import { useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { useAnnotator, type PopupProps } from '../../src';
import type { ImageAnnotation, OpenSeadragonAnnotator } from '../../src/openseadragon';

export const AnnotationPopup = (props: PopupProps<ImageAnnotation>) => {
  const { bodies } = props.annotation;

  const anno = useAnnotator<OpenSeadragonAnnotator>();

  const [value, setValue] = useState('');

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();

    const text = value.trim();
    if (!text) return;

    props.onCreateBody({ purpose: 'commenting', value: text });
    setValue('');
  }

  return (
    <div className="popup">
      {bodies.length > 0 && (
        <ul>
          {bodies.map(body => (
            <li key={body.id}>
              <span>{body.value}</span>
              <button
                className="icon-only"
                type="button"
                title="Delete"
                aria-label="Delete"
                onClick={() => props.onDeleteBody(body.id)}>
                <Trash2 className="icon" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={onSubmit}>
        <input
          type="text"
          value={value}
          placeholder="Type and press Enter"
          aria-label="Add a body"
          onChange={event => setValue(event.target.value)} />
      </form>

      {/* With `modalSelect`, clicking elsewhere does not close the popup */}
      <button
        className="popup-ok"
        type="button"
        onClick={() => anno?.cancelSelected()}>
        OK
      </button>
    </div>
  );
}
